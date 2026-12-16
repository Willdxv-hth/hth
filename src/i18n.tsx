import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import type { Entity, Region } from './data/regions'
import { story02to09 } from './story/days02to09'
import { story10to17 } from './story/days10to17'
import { story18to25 } from './story/days18to25'
import { contentTranslations, translations } from './translations'

export type Language = 'en' | 'uk' | 'hi' | 'ru' | 'fr'

export const languageOptions = [
  { id: 'en', name: 'English', locale: 'en-GB' },
  { id: 'uk', name: 'Українська', locale: 'uk-UA' },
  { id: 'hi', name: 'हिन्दी', locale: 'hi-IN' },
  { id: 'ru', name: 'Русский', locale: 'ru-RU' },
  { id: 'fr', name: 'Français', locale: 'fr-FR' },
] as const

export function isLanguage(value: string | null): value is Language {
  return languageOptions.some(option => option.id === value)
}

type Params = Readonly<Record<string, string | number>>
const languageKey = 'santas-25-days:language'
const columns = { uk: 0, hi: 1, ru: 2, fr: 3 } as const
const lookup = (key: string) => key.toLowerCase().replaceAll('’', "'").trim()
const strings = new Map(Object.entries({
  ...translations, ...contentTranslations, ...story02to09, ...story10to17, ...story18to25,
}).map(([key, row]) => [lookup(key), row]))

function storedLanguage(): Language {
  try {
    const saved = globalThis.localStorage?.getItem(languageKey) ?? null
    return isLanguage(saved) ? saved : 'en'
  } catch {
    return 'en'
  }
}

function createHelpers(language: Language) {
  const locale = languageOptions.find(option => option.id === language)!.locale
  const numberFormats = new Map<number, Intl.NumberFormat>()
  const pluralRules = new Intl.PluralRules(locale)
  const format = (value: number, digits = 0) => {
    let formatter = numberFormats.get(digits)
    if (!formatter) {
      formatter = new Intl.NumberFormat(locale, { maximumFractionDigits: digits })
      numberFormats.set(digits, formatter)
    }
    return formatter.format(value)
  }
  const t = (key: string, values: Params = {}): string => {
    const translated = language !== 'en' ? strings.get(lookup(key))?.[columns[language]] : undefined
    if (language !== 'en' && !translated) {
      const transport = key.match(/^([\d,]+) presents per trip · (\d+)\/s base throughput\.(?: Complete Day (\d+) to unlock\.)?$/)
      if (transport) {
        const [, capacity, rate, day] = transport
        const details = t('{capacity} presents per trip · {rate}/s base throughput.', {
          capacity: Number(capacity.replaceAll(',', '')), rate: Number(rate),
        })
        return day ? details + ' ' + t('Complete Day {day} to unlock.', { day: Number(day) }) : details
      }
    }
    const uppercase = translated && key === key.toUpperCase() && /[A-Z]/.test(key)
    const message = uppercase ? translated.toLocaleUpperCase(locale) : translated ?? key
    return message.replace(/\{(\w+)\}/gi, (token, name: string) => {
      const value = values[name.toLowerCase()] ?? values[name]
      return value === undefined ? token : typeof value === 'number' ? format(value) : value
    })
  }
  const regionText = (region: Region) => ({
    name: t(region.name),
    objective: t(region.objective),
    unlock: t(region.unlock),
    collectibleHint: t(region.collectibleHint),
  })
  const entityText = (entity: Entity) => ({
    name: t(entity.name),
    description: entity.kind === 'delivery'
      ? t('{name} has an open Christmas order for {count} presents.', { name: t(entity.name), count: entity.demand ?? 0 })
      : t(entity.description),
  })
  const noticeText = (source: string) => {
    const translated = t(source)
    if (language === 'en' || translated !== source) return translated
    for (const [expression, key, names] of noticePatterns) {
      const result = expression.exec(source)
      if (!result) continue
      const params: Record<string, string | number> = {}
      for (const [index, name] of names.entries()) {
        const value = result[index + 1]
        params[name] = /^\d[\d,]*$/.test(value) ? Number(value.replaceAll(',', '')) : t(value)
      }
      return t(key, params)
    }
    return source
  }
  return { language, locale, t, format, plural: (value: number) => pluralRules.select(value), regionText, entityText, noticeText }
}

const noticePatterns: readonly (readonly [RegExp, string, string[]])[] = [
  [/^Arrived at (.+)\. Explore the region to find its delivery stops\.$/, 'Arrived at {name}. Explore the region to find its delivery stops.', ['name']],
  [/^Your delivery network delivered ([\d,]+) presents while you were away\.$/, 'Your delivery network delivered {count} presents while you were away.', ['count']],
  [/^Delivered ([\d,]+) presents while you were away\.$/, 'Delivered {count} presents while you were away.', ['count']],
  [/^Discovered (.+)\. \+(\d+) Candy Canes\.$/, 'Discovered {name}. +{count} Candy Canes.', ['name', 'count']],
  [/^Quest complete: (.+)\. \+(\d+) Candy Canes\.$/, 'Quest complete: {name}. +{count} Candy Canes.', ['name', 'count']],
  [/^Collected: (.+)\. \+(\d+) Candy Canes\.$/, 'Collected: {name}. +{count} Candy Canes.', ['name', 'count']],
  [/^(.+) is ready for Christmas! \+(\d+) Candy Canes\.$/, '{name} is ready for Christmas! +{count} Candy Canes.', ['name', 'count']],
  [/^(.+) complete! \+(\d+) Candy Canes\.$/, '{name} complete! +{count} Candy Canes.', ['name', 'count']],
  [/^(.+) complete! Visit the outpost to build a permanent hub\.$/, '{name} complete! Visit the outpost to build a permanent hub.', ['name']],
  [/^(.+) already has all its presents\.$/, '{name} already has all its presents.', ['name']],
  [/^Delivering to (.+)…$/, 'Delivering to {name}…', ['name']],
  [/^Loaded (\d+) presents\.$/, 'Loaded {count} presents.', ['count']],
  [/^The delivery hub needs (\d+) Candy Canes\.$/, 'The delivery hub needs {count} Candy Canes.', ['count']],
  [/^(.+) hub built\. The workshop is supplying its delivery route\.$/, '{name} hub built. The workshop is supplying its delivery route.', ['name']],
  [/^(.+) hub upgraded\. The workshop is supplying its delivery route\.$/, '{name} hub upgraded. The workshop is supplying its delivery route.', ['name']],
  [/^You need (\d+) Candy Canes for (.+)\.$/, 'You need {count} Candy Canes for {name}.', ['count', 'name']],
  [/^(.+) equipped\.$/, '{name} equipped.', ['name']],
  [/^(.+) upgraded to level (\d+)\.$/, '{name} upgraded to level {level}.', ['name', 'level']],
  [/^(.+) resolved\. Normal service has resumed\.$/, '{name} resolved. Normal service has resumed.', ['name']],
  [/^(.+) resolved\.$/, '{name} resolved.', ['name']],
  [/^([^!]+)! (.+)$/, '{title}! {description}', ['title', 'description']],
]

type I18n = ReturnType<typeof createHelpers> & { setLanguage: (language: Language) => void }
const I18nContext = createContext<I18n>({ ...createHelpers('en'), setLanguage: () => undefined })

export function I18nProvider({ children }: { children: ReactNode }) {
  const [language, setLanguage] = useState(storedLanguage)
  const helpers = useMemo(() => createHelpers(language), [language])
  const value = useMemo(() => ({ ...helpers, setLanguage }), [helpers])

  useEffect(() => {
    document.documentElement.lang = helpers.locale
    try {
      globalThis.localStorage?.setItem(languageKey, language)
    } catch {
      // The selected language remains available for the current session.
    }
  }, [helpers.locale, language])

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>
}

/** Translate source messages with named parameters, and format game numbers in the selected locale. */
export const useI18n = () => useContext(I18nContext)
