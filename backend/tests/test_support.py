from dataclasses import replace
from smtplib import SMTPServerDisconnected
from unittest.mock import patch
from uuid import uuid4

from backend.support import RETRY_DELAYS, process_notifications, prune_support
from backend.tests.helpers import ApiTestCase


class SupportTests(ApiTestCase):
    def submission(self, **changes):
        return {"request_id": str(uuid4()), "message": "The calendar door is covered.",
                "reply_email": "player@example.org", **changes}

    def submit(self, payload=None):
        result = self.client.post("/v1/support/tickets", json=payload or self.submission())
        self.assertEqual(result.status_code, 201, result.text)
        return result.json()

    def record(self, reference):
        with self.connect() as db:
            return db.execute("SELECT * FROM support_tickets WHERE reference=?", (reference,)).fetchone()

    def configure_mail(self):
        settings = replace(self.settings, smtp_host="smtp.example.org", smtp_from_address="game@example.org",
                           smtp_to_address="owner@example.org", smtp_username="smtpuser", smtp_password="test-pass")
        self.app.state.settings = settings
        return settings

    def test_email_copy_to_fixed_recipient(self):
        settings = self.configure_mail()
        for address in ("player@example.org", None):
            payload = self.submission(message="Help with a present 🎁", reply_email=address)
            result = self.client.post("/v1/support/tickets?email_copy=true", json=payload)
            reference = result.json()["reference"]
            with patch("backend.support.smtplib.SMTP") as smtp:
                process_notifications(settings, self.record(reference)["created_at"])
                mail = smtp.return_value.send_message.call_args.args[0]
                self.assertEqual(mail["To"], "owner@example.org")
                self.assertEqual(mail["Reply-To"], address)
                self.assertIn(payload["message"], mail.get_content())
                self.assertIn(reference, mail["Subject"])

    def test_retry_does_not_change_original_disclosure(self):
        payload = self.submission()
        reference = self.submit(payload)["reference"]
        self.client.post("/v1/support/tickets?email_copy=true", json=payload)
        self.assertEqual(self.record(reference)["email_copy"], 0)

    def test_submission_returns_reference_survives_smtp_unconfigured_and_is_idempotent(self):
        payload = self.submission()
        receipt = self.submit(payload)
        self.assertEqual(self.submit(payload), receipt)
        self.assertEqual(set(receipt), {"reference", "status"})
        self.assertEqual(receipt["status"], "open")
        self.assertRegex(receipt["reference"], r"^HTH-(?:[A-Z2-7]{4}-){3}[A-Z2-7]{4}$")
        self.assertEqual(self.record(receipt["reference"])["delivery_status"], "disabled")
        response = self.client.post("/v1/support/tickets", json={**payload, "message": "Changed ticket text"})
        self.assertEqual(response.status_code, 409)
        with self.connect() as db:
            self.assertEqual(db.execute("SELECT count(*) FROM support_tickets").fetchone()[0], 1)

    def test_only_owner_can_read_message_reply_address_or_change_status(self):
        payload = self.submission()
        receipt = self.submit(payload)
        reference = receipt["reference"]
        base = "/v1/admin/tickets"
        path = f"{base}/{reference}"
        lookup = {"reference": reference}
        self.assertEqual(self.client.get(base).status_code, 401)
        self.assertEqual(self.client.patch(path, json={"status": "resolved"}).status_code, 401)
        owner = self.login()
        page = self.client.get(base, headers=owner).json()
        self.assertEqual(page["tickets"][0]["message"], payload["message"])
        self.assertEqual(page["tickets"][0]["reply_email"], payload["reply_email"])
        self.assertFalse(page["has_more"])
        response = self.client.patch(path, json={"status": "resolved"}, headers=owner)
        self.assertEqual(response.status_code, 200, response.text)
        self.assertEqual(self.client.post("/v1/support/status", json=lookup).json(), {**lookup, "status": "resolved"})
        self.client.post("/v1/admin/logout", headers=owner)
        self.assertEqual(self.client.get(base, headers=owner).status_code, 401)

    def test_spam_limits_apply_even_to_invalid_submissions(self):
        for content in ({"message": "   "}, {"message": "a"*2001}, {"reply_email": "user@x\r\nBcc: bad@example.org"},
                        {"reply_email": "person@example.org,attacker@example.org"}):
            result = self.client.post("/v1/support/tickets", json=self.submission(**content))
            self.assertEqual(result.status_code, 422, result.text)
        result = self.client.post("/v1/support/tickets", json=self.submission())
        self.assertEqual(result.status_code, 429)
        self.assertIn("retry-after", result.headers)

    def test_smtp_retries_only_when_due_then_marks_sent(self):
        settings = self.configure_mail()
        reference = self.submit()["reference"]
        row = self.record(reference)
        self.assertEqual(row["delivery_status"], "queued")
        now = row["created_at"]
        with patch("backend.support.smtplib.SMTP") as constructor:
            smtp = constructor.return_value
            smtp.send_message.side_effect = SMTPServerDisconnected("test SMTP unavailable")
            process_notifications(settings, now)
            record = self.record(reference)
            self.assertEqual((record["delivery_status"], record["attempts"]), ("retry", 1))
            self.assertEqual(record["next_attempt_at"], now + 60)
            smtp.send_message.side_effect = None
            process_notifications(settings, now + 59)
            self.assertEqual(smtp.send_message.call_count, 1)
            process_notifications(settings, now + 60)
            record = self.record(reference)
            self.assertEqual((record["delivery_status"], record["attempts"]), ("sent", 2))
            self.assertEqual(record["status"], "open")
            smtp.starttls.assert_called()
            smtp.login.assert_called_with(settings.smtp_username, settings.smtp_password)
            message = smtp.send_message.call_args.args[0]
            self.assertEqual(message["To"], "owner@example.org")
            self.assertIn(reference, message.as_string())
            self.assertNotIn("player@example.org", message.as_string())
            self.assertNotIn("calendar door", message.as_string())

    def test_permanent_mail_failure_leaves_ticket_for_owner(self):
        settings = self.configure_mail()
        reference = self.submit(self.submission(reply_email=None))["reference"]
        now = self.record(reference)["created_at"]
        with patch("backend.support.send_notification", side_effect=TimeoutError) as send:
            for delay in RETRY_DELAYS:
                process_notifications(settings, now)
                self.assertEqual(self.record(reference)["delivery_status"], "retry")
                now += delay
            process_notifications(settings, now)
            process_notifications(settings, now + 86400)
        row = self.record(reference)
        self.assertEqual(send.call_count, 5)
        self.assertEqual((row["status"], row["delivery_status"], row["attempts"]), ("open", "failed", 5))
        self.assertIsNone(row["reply_email"])

    def test_crashed_worker_lease_expires_and_retention_removes_private_fields(self):
        settings = self.configure_mail()
        reference = self.submit()["reference"]
        now = self.record(reference)["created_at"]
        with self.connect() as db:
            db.execute("UPDATE support_tickets SET next_attempt_at = ?, lease_token = 'expired-worker'", (now+300,))
        with patch("backend.support.send_notification") as send:
            process_notifications(settings, now)
            send.assert_not_called()
            process_notifications(settings, now+300)
            send.assert_called_once_with(settings, reference)
        with self.connect() as db:
            cutoff = now + settings.support_retention_days * 86400
            prune_support(db, cutoff-1, settings.support_retention_days)
            self.assertEqual(db.execute("SELECT count(*) FROM support_tickets").fetchone()[0], 1)
            prune_support(db, cutoff, settings.support_retention_days)
        self.assertIsNone(self.record(reference))
        self.assertEqual(self.client.post("/v1/support/status", json={"reference": reference}).status_code, 404)
