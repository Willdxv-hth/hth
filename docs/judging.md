# Hack the Halls demo

## Opening line

“Can Santa deliver Christmas on his own? Start with one cottage and build a network that keeps working while you travel.”

## A two-minute route

1. **Show a delivery.** In a fresh browser, move left once and press E. Let Bernard explain the goal. Enter reveals the line and another Enter closes it. Walk five tiles left, then one up. At the cottage press E, then E again to help. Point out the resident waving, the reward and the new workshop marker.
2. **Explain a decision.** In practice, go down once, right six times and up twice. E refills the sleigh. In the main adventure, 15 gifts remain after the first order. Carrying 15 instead of 10 saves a return trip. A faster crew cuts unloading time. Saving 25 canes funds automation after the orders are complete.
3. **Show the payoff.** Finish practice or select Skip Tutorial. Open Hackathon Demo → Elf takeover. This replaces the demo save, so export it first if needed. At the same cottage, build the hub. Take your hands off the controls. Show the queue falling and the total rising. The queue belongs to the whole region.
4. **Change scale.** Open the Advent calendar and choose Day 8. Point out the crossing on the map, then travel. Open Delivery network and show that Day 1 still works. If time permits, use Mid Game to show the limiting resource.
5. **Finish.** Choose Hackathon Demo → Finale. Explain that this prepared save already met the region and hub requirements. Launch Christmas Express and show the completion report.

## What to show the judges

| Criterion | Evidence |
| --- | --- |
| Innovation and creativity | The first hand-delivered route becomes a working automated supply chain. |
| Technical execution | Show the timer and manual unload sharing one settlement path in `src/simulation/network.ts`. Demonstrate date locks, separate saves or the optional owner dashboard using approved demo data only. |
| Design and user experience | Hand over the keyboard. Prompts follow Santa, text advances on input and the calendar previews the destination. |
| Festive spirit | Open a door, watch a resident receive a gift and straighten the star on the crooked tree. |
| Practicality and impact | A short daily activity runs without an account and has an offline edition. Use the [playtest](usability-playtest.md) for evidence about players returning for a second order. |
| Presentation quality | Rehearse on the judging device. Keep the offline game available. Show the live queue changing instead of reading a feature list. |
| Teamwork and collaboration | Each contributor should explain a decision they made, show the relevant work and hand over to the next person. Credit design, testing and presentation work as well as code. |

The four core requirements can be inspected in the playable build, its keyboard and touch interface, the commented Git repository linked from the README and the Christmas delivery loop. The judging panel assigns scores.
