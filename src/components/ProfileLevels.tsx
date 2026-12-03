import React from 'react';
import {ArrowDown,ArrowUp} from 'lucide-react';
import {giftLevel} from '../lib/giftLevel';
import {useLanguage} from '../i18n/LanguagePicker';
export function ProfileLevels({user,compact=false}:{user:any;compact?:boolean}){
 const {language,t}=useLanguage();
 const sending=giftLevel(user?.giftSentCoins).level,receiving=giftLevel(user?.giftReceivedCoins).level;
 const number=(n:number)=>n.toLocaleString(language==='bn'?'bn-BD':'en-US');
 return <span data-no-translate="true" className={'profile-level-badges '+(compact?'compact':'')} aria-label={t(`Sending level ${sending}, Receiving level ${receiving}`,`পাঠানোর লেভেল ${number(sending)}, পাওয়ার লেভেল ${number(receiving)}`)}><span className="profile-sending-level rg-chip" title={t('Gift sending level','গিফট পাঠানোর লেভেল')}><ArrowUp size={12}/> {compact?t('S','পা'):t('Sending','পাঠানো')} {t('Lv.','লেভেল ')}{number(sending)}</span><span className="profile-receiving-level rg-chip" title={t('Gift receiving level','গিফট পাওয়ার লেভেল')}><ArrowDown size={12}/> {compact?t('R','প্রা'):t('Receiving','পাওয়া')} {t('Lv.','লেভেল ')}{number(receiving)}</span></span>;
}
