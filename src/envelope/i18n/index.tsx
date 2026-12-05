import { createContext, useContext } from 'react';
import { storage } from '../storage';
import * as common from './common';
import * as create from './create';
import * as tally from './tally';
import * as voter from './voter';

export type Lang = 'en' | 'ko';

/**
 * Strings are namespaced by area so each screen owns its own module:
 * t.common.*, t.create.*, t.voter.*, t.tally.*. Each module exports `en` and `ko: typeof en`.
 */
export const dicts = {
  en: { common: common.en, create: create.en, voter: voter.en, tally: tally.en },
  ko: { common: common.ko, create: create.ko, voter: voter.ko, tally: tally.ko },
};
export type Dict = (typeof dicts)['en'];

const LANG_KEY = 'sugarpill:lang';

export function detectLang(): Lang {
  const saved = storage.get(LANG_KEY);
  if (saved === 'en' || saved === 'ko') return saved;
  const prefs = navigator.languages?.length ? navigator.languages : [navigator.language];
  return prefs.some((l) => l?.toLowerCase().startsWith('ko')) ? 'ko' : 'en';
}

export function saveLang(lang: Lang) {
  storage.set(LANG_KEY, lang);
}

export interface LangContextValue {
  lang: Lang;
  t: Dict;
  setLang: (lang: Lang) => void;
}

export const LangContext = createContext<LangContextValue>({
  lang: 'en',
  t: dicts.en,
  setLang: () => {},
});

export function useT(): LangContextValue {
  return useContext(LangContext);
}
