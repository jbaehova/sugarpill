import { createContext, useContext } from 'react';
import * as common from './common';
import * as create from './create';
import * as tally from './tally';
import * as voter from './voter';

/**
 * The envelope's strings, English only. They are namespaced by area so each screen owns its
 * own module: t.common.*, t.create.*, t.voter.*, t.tally.*.
 */
export const dict = { common: common.en, create: create.en, voter: voter.en, tally: tally.en };
export type Dict = typeof dict;

export interface LangContextValue {
  t: Dict;
}

export const LangContext = createContext<LangContextValue>({ t: dict });

export function useT(): LangContextValue {
  return useContext(LangContext);
}
