import type {VoiceEffect} from '../lib/voiceEffects';
import {activeRankingAward} from '../lib/rankingAwards';
import {ensureVoiceMembership} from '../lib/voiceMembership';
import {EventCenter} from './EventCenter';
import {addDoc,orderBy,limit,updateDoc,onSnapshot,query,where,setDoc,deleteDoc,runTransaction,getDocs,getDoc} from '../lib/reliableFirestore';
import {LanguagePicker} from '../i18n/LanguagePicker';
import {RoomWelcome} from './RoomWelcome';
import {liveGames,roomThemes,roomThemeDetails} from '../design/catalog';
import {ProfilePhotoEditor} from './ProfilePhotoEditor';
import {useRoomAudio} from '../lib/useRoomAudio';
import {useMediaAssets,MediaAvatar,EntryMedia} from './MediaAssets';
import {RoomGiftFlights} from './RoomGiftFlights';
import {sendDirectGift} from '../lib/gifts';
import React, { useState, useEffect, useRef } from 'react';
import { 
  Volume2, 
  VolumeX, 
  Mic, 
  MicOff, 
  Heart, 
  X, 
  Gamepad2, 
  Gift, 
  Coins, 
  Smile, 
  Send, 
  Copy,
  Check,
  ChevronDown,
  LogOut,
  Maximize2,
  Ban,
  Car,
  Crown,
  Diamond,
  Flower2,
  Gem,
  Home,
  KeyRound,
  Lock,
  Mail,
  Megaphone,
  MessageCircle,
  Rocket,
  Settings,
  Shield,
  SlidersHorizontal,
  Sparkles,
  Star,
  Trophy,
  Unlock,
  User
} from 'lucide-react';
import { auth, db } from '../firebase';
import { collection, doc, serverTimestamp } from 'firebase/firestore';
import { VoiceRoom, UserProfile } from '../types';

interface Props {
  room: VoiceRoom;
  user: UserProfile;
  customGifts?: any[];
  onUpdateCoins: (newCoins: number, note: string) => void;
  onOpenGame: (gameId: string) => void;
  onOpenWallet: () => void;
  onMinimize: () => void;
  onLeaveRoom: () => void;
  onClose?: () => void;
  onOpenUsers: (uid?:string) => void;
  onOpenMessages?:()=>void;
  onUpdateRoom?: (updatedRoom: any) => void;
}

const GIFTS = [
  { emoji: '❤️', name: 'হার্ট', cost: 1 },
  { emoji: '🌹', name: 'গোলাপ', cost: 10 },
  { emoji: '⭐', name: 'স্টার', cost: 250 },
  { emoji: '💍', name: 'লাভ রিং', cost: 750 },
  { emoji: '💎', name: 'ডায়মন্ড', cost: 1100 },
  { emoji: '🚗', name: 'VIP কার', cost: 2000 },
  { emoji: '🚀', name: 'রকেট', cost: 5000 },
  { emoji: '👑', name: 'ক্রাউন', cost: 15000 },
];

const REACTIONS = ['❤️', '👏', '😂', '🔥', '😍', '🎉'];

const GIFT_ICONS = [Heart, Flower2, Star, Gem, Diamond, Car, Rocket, Crown];

const ROOM_GAMES=liveGames.map(g=>({...g,desc:'একই সার্ভার ও ওয়ালেট',bg:'from-[#8a5a12] to-[#14041f]'}));

export const VoiceRoomView: React.FC<Props> = ({
  room:roomInput,
  user,
  customGifts,
  onUpdateCoins,
  onOpenGame,
  onOpenWallet,
  onMinimize,
  onLeaveRoom,
  onClose,
  onOpenUsers,
  onOpenMessages,
  onUpdateRoom,
}) => {
  const [roomData,setRoomData]=useState<Partial<VoiceRoom>>({});
  const room={...roomInput,...roomData};
  useEffect(()=>{setRoomData({});return onSnapshot(doc(db,'rooms',roomInput.id),s=>{if(s.exists())setRoomData(s.data())},()=>{})},[roomInput.id]);
  const seatCount = Number(room.sc) || (room.d ? 12 : 8);
  const isCurrentUserHost=Boolean(auth.currentUser&&room.hostId===auth.currentUser.uid);
  const [seatedIndex, setSeatedIndex] = useState<number | null>(() => {
    return null;
  });
  const [isMicOn, setIsMicOn] = useState<boolean>(false);
  const [isRoomSoundOn, setIsRoomSoundOn] = useState<boolean>(true);
  const [isFollowed, setIsFollowed] = useState<boolean>(false);
  useEffect(()=>{if(!auth.currentUser)return;return onSnapshot(doc(db,'users',auth.currentUser.uid,'roomLibrary',String(room.id)),snap=>setIsFollowed(snap.data()?.followed===true));},[room.id]);
  async function followRoom(){if(!auth.currentUser)return;try{await setDoc(doc(db,'users',auth.currentUser.uid,'roomLibrary',String(room.id)),{followed:!isFollowed},{merge:true})}catch{setSeatError('রুম ফলো সেভ হয়নি। নতুন Rules প্রকাশ করুন।')}}
  const [chatMessages, setChatMessages] = useState<{ id: string; type: 'chat' | 'gift' | 'notice'; text: string; sender: string }[]>([
    { id: '1', type: 'notice', text: `📢 ${room.ann || 'রুমে স্বাগতম! সবাই মিলে আড্ডা দিই 🎉'}`, sender: 'System' },
    { id: '2', type: 'notice', text: `🎉 ${user.name} রুমে প্রবেশ করেছেন`, sender: 'System' },
  ]);
  const [inputText, setInputText] = useState<string>('');
  const [activeChatTab, setActiveChatTab] = useState<'All' | 'Chat' | 'Gift' | 'Notice'>('All');
  const [showGiftModal, setShowGiftModal] = useState<boolean>(false);
  const [showReactionModal, setShowReactionModal] = useState<boolean>(false);
  const [eventsOpen,setEventsOpen]=useState(false),[toolsOpen,setToolsOpen]=useState(false);
  const [moreOpen,setMoreOpen]=useState(false),[roomProfileOpen,setRoomProfileOpen]=useState(false);
  const [roomBackgroundDraft,setRoomBackgroundDraft]=useState('');
  const [roomNameDraft,setRoomNameDraft]=useState(''),[roomAnnDraft,setRoomAnnDraft]=useState(''),[roomSaveBusy,setRoomSaveBusy]=useState(false),[roomThemeDraft,setRoomThemeDraft]=useState(0),[roomSeatCountDraft,setRoomSeatCountDraft]=useState<number>(room.sc || (room.d ? 12 : 8)),[roomLockedDraft,setRoomLockedDraft]=useState(false);
  const [selectedSeatUser, setSelectedSeatUser] = useState<any | null>(null);
  const [giftRecipients, setGiftRecipients] = useState<string[]>([]);
  const [selectedGiftIndex, setSelectedGiftIndex] = useState<number>(0);
  const [giftQuantity, setGiftQuantity] = useState<number>(1);
  const [giftBusy, setGiftBusy] = useState<boolean>(false);
  const [giftStatus, setGiftStatus] = useState<string>('');

  useEffect(()=>{
    if(roomProfileOpen){
      setSeatError('');
      setRoomNameDraft(room.name);
      setRoomAnnDraft(room.ann||'');
      setRoomThemeDraft(Number(room.th||0) % roomThemes.length);
      setRoomSeatCountDraft(room.sc || (room.d ? 12 : 8));
      setRoomLockedDraft((room as any).locked===true);
      setRoomBackgroundDraft(String((room as any).customBackgroundId||''));
    }
  },[roomProfileOpen,room.id,room.th,room.sc]);

  async function saveRoomProfile(){
    if(!isCurrentUserHost||roomSaveBusy||!roomNameDraft.trim())return;
    setRoomSaveBusy(true);
    const payload = {
      name: roomNameDraft.trim(),
      ann: roomAnnDraft.trim(),
      th: roomThemeDraft,
      customBackgroundId:roomBackgroundDraft,
      sc: roomSeatCountDraft,
      locked: roomLockedDraft,
      hostId: room.hostId || auth.currentUser?.uid || ''
    };
    try{
      await setDoc(doc(db,'rooms',room.id), payload, { merge: true });
      setRoomData(p => ({ ...p, ...payload }));
      onUpdateRoom?.({ ...room, ...payload });
      setSeatError('✅ রুমের থিম ও সিট সংখ্যা সফলভাবে সেভ হয়েছে');
      setRoomProfileOpen(false);
    }catch(err){
      setSeatError('সেটিংস সেভ হয়নি। নিচের সিটে কেউ বসে থাকলে তাঁকে আগে উপরের সিটে আনুন, তারপর আবার চেষ্টা করুন।');
    }finally{
      setRoomSaveBusy(false);
    }
  }
  const [showGameDrawer, setShowGameDrawer] = useState<boolean>(false);
  const [showExitConfirm, setShowExitConfirm] = useState<boolean>(false);
  const [seatAction,setSeatAction]=useState<number|null>(null),[chatOpen,setChatOpen]=useState(false);
  const enteredAt=useRef(Date.now());
  const [roomReady,setRoomReady]=useState(false);
  const [floatingParticles, setFloatingParticles] = useState<{ id: number; emoji: string; x: number }[]>([]);
  const [giftOverlay, setGiftOverlay] = useState<{ emoji: string; text: string } | null>(null);
  const [roomCoinTotal, setRoomCoinTotal] = useState<number>(room.tot || 0);
  const [copied, setCopied] = useState<boolean>(false);

  const [seats, setSeats] = useState<{ name: string; avatar: string; isSpeaking: boolean }[]>(() => {
    const arr = Array(seatCount).fill(null);
    if (room.oc) {
      room.oc.forEach(o => {
        if (o.s < seatCount) {
          arr[o.s] = { name: o.n, avatar: o.av, isSpeaking: false };
        }
      });
    }
    // If the room was created by this user or user is the host, ensure they sit on Seat 1 (index 0)
    if (isCurrentUserHost) {
      arr[0] = { name: user.name, avatar: user.img ? '👤' : (user.av || '🎤'), isSpeaking: false };
    }
    return arr;
  });

  const mediaAssets=useMediaAssets();
  const [roomEntry,setRoomEntry]=useState<any>(null);
  const [liveMembers,setLiveMembers] = useState<any[]>([]);
  useEffect(()=>{
    if(!auth.currentUser)return;
    let initial=true;let seen=new Set<string>();setRoomEntry(null);
    return onSnapshot(query(collection(db,'users'),where('currentRoomId','==',room.id)),snapshot=>{const members=snapshot.docs.map(d=>({...d.data(),uid:d.id})).filter((u:any)=>u.online&&!['banned','archived'].includes(u.status)&&(u.uid===auth.currentUser?.uid||Date.now()-(u.lastSeen?.toMillis?.()||0)<90000));if(!initial)for(const member of members)if(!seen.has(member.uid)&&member.uid!==auth.currentUser?.uid)setRoomEntry({...member,at:Date.now()});seen=new Set(members.map(m=>m.uid));initial=false;setLiveMembers(members)},()=>{});
  },[room.id]);

  const [roomRoles,setRoomRoles]=useState<Record<string,any>>({}),[roomControls,setRoomControls]=useState<Record<string,any>>({}),[policyOpen,setPolicyOpen]=useState(false),[policyTarget,setPolicyTarget]=useState(''),[policyStatus,setPolicyStatus]=useState('');
  const myUid=auth.currentUser?.uid||'';
  const [seatPolicyReady,setSeatPolicyReady]=useState(false);
  const [lockedSeats,setLockedSeats]=useState<number[]>([]),[policyBusy,setPolicyBusy]=useState(false),[adminId,setAdminId]=useState('');
  useEffect(()=>{setSeatPolicyReady(false);return onSnapshot(doc(db,'rooms',room.id,'seatPolicy','config'),{includeMetadataChanges:true},s=>{if(!s.metadata.fromCache){setLockedSeats(s.data()?.locked||[]);setSeatPolicyReady(true)}},()=>{setSeatPolicyReady(false);setSeatError('Seat permissions could not load. Publish the latest Firebase rules.')})},[room.id]);
  const [policyUsers,setPolicyUsers]=useState<Record<string,any>>({});
  const policyIds=Array.from(new Set([...Object.keys(roomRoles),...Object.keys(roomControls)])).sort().join('|');
  useEffect(()=>{if(!policyOpen)return;let stopped=false;void Promise.all(policyIds.split('|').filter(Boolean).map(async uid=>{const snap=await getDoc(doc(db,'users',uid));return [uid,snap.data()||{}]})).then(rows=>{if(!stopped)setPolicyUsers(Object.fromEntries(rows))}).catch(()=>{});return()=>{stopped=true}},[policyOpen,policyIds]);
  const canLockSeats=isCurrentUserHost||(roomRoles[myUid]?.role==='admin'&&roomRoles[myUid]?.canLockSeats===true);
  const canModerate=isCurrentUserHost||roomRoles[myUid]?.role==='admin';
  useEffect(()=>{if(!auth.currentUser)return;const a=onSnapshot(collection(db,'rooms',room.id,'roles'),v=>setRoomRoles(Object.fromEntries(v.docs.map(d=>[d.id,d.data()]))),()=>{});const b=onSnapshot(collection(db,'rooms',room.id,'controls'),v=>setRoomControls(Object.fromEntries(v.docs.map(d=>[d.id,d.data()]))),()=>{});return()=>{a();b()}},[room.id]);
  useEffect(()=>{const c=roomControls[myUid];if(c?.muted)setIsMicOn(false);if(c?.blocked){onLeaveRoom()}},[roomControls,myUid]);
  const [voiceEffect,setVoiceEffect]=useState<VoiceEffect>('normal');
  const voice=useRoomAudio(room.id,isMicOn,isRoomSoundOn,seatedIndex!==null&&!roomControls[myUid]?.muted&&!roomControls[myUid]?.blocked,roomControls,roomReady,voiceEffect);
  async function policyAction(action:string){if(!policyTarget)return;setPolicyStatus('সেভ হচ্ছে…');try{if(action==='admin')await setDoc(doc(db,'rooms',room.id,'roles',policyTarget),{role:'admin',canLockSeats:false});else if(action==='lock-permission'||action==='no-lock-permission')await updateDoc(doc(db,'rooms',room.id,'roles',policyTarget),{canLockSeats:action==='lock-permission'});else if(action==='user')await deleteDoc(doc(db,'rooms',room.id,'roles',policyTarget));else await runTransaction(db,async t=>{const ref=doc(db,'rooms',room.id,'controls',policyTarget),old=await t.get(ref);t.set(ref,{muted:action==='clear'?false:action==='mute'?true:old.data()?.muted===true,blocked:action==='clear'?false:action==='block'?true:old.data()?.blocked===true})});setPolicyStatus('✅ সেভ হয়েছে')}catch{setPolicyStatus('সেভ হয়নি। অনুমতি ও নতুন রুম রুলস পরীক্ষা করুন।')}}

  async function toggleSeatLock(index:number){if(!canLockSeats||policyBusy)return;setPolicyBusy(true);setPolicyStatus('সেভ হচ্ছে…');try{await runTransaction(db,async t=>{const ref=doc(db,'rooms',room.id,'seatPolicy','config'),snap=await t.get(ref);const previous:number[]=snap.data()?.locked||[];t.set(ref,{locked:previous.includes(index)?previous.filter(i=>i!==index):[...previous,index].sort((a,b)=>a-b),updatedBy:myUid,updatedAt:serverTimestamp()})});setPolicyStatus('✅ সিটের লক সেভ হয়েছে')}catch{setPolicyStatus('সিট লক সেভ হয়নি। অনুমতি ও নতুন Rules পরীক্ষা করুন।')}finally{setPolicyBusy(false)}}
  async function lockAllSeats(){if(!canLockSeats||policyBusy)return;setPolicyBusy(true);try{await runTransaction(db,async tx=>{const ref=doc(db,'rooms',room.id,'seatPolicy','config'),snap=await tx.get(ref),old=snap.data()?.locked||[];tx.set(ref,{locked:old.length===seatCount?[]:Array.from({length:seatCount},(_,i)=>i),updatedBy:myUid,updatedAt:serverTimestamp()})});setSeatAction(null);setPolicyStatus('✅ সব সিটের অনুমতি সেভ হয়েছে')}catch{setSeatError('সিটের অনুমতি সেভ হয়নি।')}finally{setPolicyBusy(false)}}
  async function findAdmin(){if(!isCurrentUserHost||!adminId.trim()||policyBusy)return;setPolicyBusy(true);try{const result=await getDocs(query(collection(db,'users'),where('id','==',adminId.trim())));const user=result.docs[0];if(!user||['banned','archived'].includes(user.data().status)){setPolicyStatus('সক্রিয় ইউজার পাওয়া যায়নি।');return}if(user.id===room.hostId){setPolicyStatus('রুম ওনার ইতিমধ্যে সব অনুমতি পান।');return}setPolicyTarget(user.id);await setDoc(doc(db,'rooms',room.id,'roles',user.id),{role:'admin',canLockSeats:false});setPolicyStatus(`✅ ID ${adminId.trim()} রুম অ্যাডমিন হয়েছেন। চাইলে সিট লকের অনুমতি দিন।`)}catch{setPolicyStatus('অ্যাডমিন সেভ হয়নি। সংযোগ ও অনুমতি পরীক্ষা করুন।')}finally{setPolicyBusy(false)}}

  const chatScrollRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (chatScrollRef.current) {
      chatScrollRef.current.scrollTop = chatScrollRef.current.scrollHeight;
    }
  }, [chatMessages, activeChatTab]);

  const [seatBusy,setSeatBusy]=useState(false),[seatError,setSeatError]=useState('');
  const seatLock=useRef(false);
  const liveSeats=Array.from({length:seatCount},(_,index)=>liveMembers.filter(m=>m.roomSeat===index).sort((a,b)=>a.uid.localeCompare(b.uid))[0]||null);
  useEffect(()=>{let stopped=false;setRoomReady(false);setSeatedIndex(null);setIsMicOn(false);enteredAt.current=Date.now();const uid=auth.currentUser?.uid;if(!uid)return;
    const ref=doc(db,'users',uid);
    const stop=onSnapshot(ref,snap=>{const profile=snap.data();if(stopped||profile?.currentRoomId!==room.id)return;setRoomReady(true);setSeatedIndex(Number.isInteger(profile.roomSeat)?profile.roomSeat:null)},()=>setSeatError('সিটের তথ্য লোড হয়নি। সংযোগ পরীক্ষা করুন।'));
    void runTransaction(db,tx=>ensureVoiceMembership(tx,ref,room.id,(room as any).entrySeat??null,serverTimestamp())).then(seat=>{if(!stopped){setRoomReady(true);setSeatedIndex(seat)}}).catch(()=>{if(!stopped)setSeatError('রুমের সংযোগ সেভ হয়নি। রুমে আবার ঢুকুন।')});
    return()=>{stopped=true;stop()};
  },[room.id]);
  const handleSeatClick = async (index:number) => {
    if(seatLock.current)return;
    if(!roomReady){setSeatError('রুমের সংযোগ তৈরি হচ্ছে…');return;}
    if(!seatPolicyReady){setSeatError('Seat permissions are loading. Please wait.');return;}
    if(!auth.currentUser){setSeatError('রুমে বসতে Google দিয়ে লগইন করুন।');return;}
    const occupant=liveSeats[index];
    if(occupant&&occupant.uid!==auth.currentUser.uid){onOpenUsers(occupant.uid);return;}
    if(seatedIndex!==index&&lockedSeats.includes(index)){setSeatError('🔒 এই সিট লক করা আছে।');return;}
    seatLock.current=true;setSeatBusy(true);setSeatError('');voice.unlock();
    const next=seatedIndex===index?null:index;
    try{await updateDoc(doc(db,'users',auth.currentUser.uid),{currentRoomId:room.id,roomSeat:next,online:true,lastSeen:serverTimestamp()});setRoomReady(true);setSeatedIndex(next);setIsMicOn(next!==null&&!roomControls[myUid]?.muted&&!roomControls[myUid]?.blocked)}catch{setSeatError('সিট সেভ হয়নি। সংযোগ পরীক্ষা করুন।')}finally{seatLock.current=false;setSeatBusy(false)}
  };

  const [micBusy,setMicBusy]=useState(false);const micLock=useRef(false);
  const handleMicToggle = async () => {
    if(micLock.current)return;
    if (seatedIndex === null) {
      alert('মাইক চালু করতে আগে যেকোনো একটি সিটে বসুন!');
      return;
    }
    if(roomControls[myUid]?.muted){setSeatError('রুম অ্যাডমিন আপনার মাইক বন্ধ রেখেছেন।');return;}
    if(isMicOn&&voice.speaking){setIsMicOn(false);return;}
    micLock.current=true;setMicBusy(true);setSeatError('');try{if(await voice.permission())setIsMicOn(true);else setSeatError(voice.failureReason());}finally{micLock.current=false;setMicBusy(false);}
  };

  const [chatBusy,setChatBusy]=useState(false);
  useEffect(()=>{if(!auth.currentUser)return;return onSnapshot(query(collection(db,'rooms',room.id,'chat'),orderBy('createdAt','desc'),limit(100)),snapshot=>{const messages=snapshot.docs.map(d=>({id:d.id,type:'chat' as const,text:String(d.data().text||''),sender:String(d.data().senderName||'ইউজার')})).reverse();setChatMessages(previous=>[...previous.filter(m=>m.type!=='chat'),...messages])},()=>setSeatError('চ্যাট সংযোগ পাওয়া যাচ্ছে না। আবার চেষ্টা করুন।'))},[room.id]);
  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if(chatBusy||!auth.currentUser||!inputText.trim()||roomControls[myUid]?.blocked)return;
    setChatBusy(true);try{await addDoc(collection(db,'rooms',room.id,'chat'),{senderId:myUid,senderName:user.name,text:inputText.trim(),createdAt:serverTimestamp()});setInputText('')}catch{setSeatError('মেসেজ সেভ হয়নি। সংযোগ ও Rules পরীক্ষা করুন।')}finally{setChatBusy(false)}
  };

  const triggerReaction = (emoji: string) => {
    const id = Date.now();
    const x = Math.floor(20 + Math.random() * 60);
    setFloatingParticles(prev => [...prev, { id, emoji, x }]);
    setShowReactionModal(false);
    setTimeout(() => {
      setFloatingParticles(prev => prev.filter(p => p.id !== id));
    }, 2000);
  };

  const allAvailableGifts = (customGifts && customGifts.length > 0
    ? customGifts.map((g: any) => ({ emoji: g.icon || g.emoji || '🎁', name: g.name, cost: g.price || g.cost || 10, image: g.image }))
    : GIFTS
  );

  async function handleRealTimeGift() {
    if (giftBusy) return;
    const item = allAvailableGifts[selectedGiftIndex];
    if (!item) return;

    let targetUids = [...giftRecipients];
    if (targetUids.length === 0) {
      // If none selected, default to all live members except self, or all seated occupants, or self
      const others = liveMembers.filter(m => m.uid !== myUid).map(m => m.uid);
      const seatedOthers = liveSeats.filter(s => s && s.uid && s.uid !== myUid).map(s => s.uid);
      targetUids = seatedOthers.length > 0 ? seatedOthers : others.length > 0 ? others : [myUid || 'self'];
    }

    const totalCost = item.cost * giftQuantity * targetUids.length;
    if (user.coins < totalCost) {
      alert(`আপনার ওয়ালেটে পর্যাপ্ত কয়েন নেই! প্রয়োজন: 🪙 ${totalCost.toLocaleString()}`);
      onOpenWallet();
      return;
    }

    setGiftBusy(true);
    setGiftStatus('🎁 গিফট পাঠানো হচ্ছে…');

    try {
      let sentCount = 0;
      for (const targetUid of targetUids) {
        const targetMember = liveMembers.find(m => m.uid === targetUid) || liveSeats.find(s => s?.uid === targetUid) || {
          uid: targetUid,
          id: targetUid,
          name: targetUid === myUid ? user.name : 'রুমের বন্ধু',
          avatar: '👤'
        };

        await sendDirectGift(db, {
          senderId: myUid || auth.currentUser?.uid || '',
          receiverId: targetUid,
          roomId: room.id,
          item,
          quantity: giftQuantity
        });
        sentCount++;
      }

      onUpdateCoins(user.coins - totalCost, `রুমে ${item.name} গিফট পাঠানো (${sentCount} জনকে)`);
      setRoomCoinTotal(tot => tot + totalCost);

      setChatMessages(prev => [
        ...prev,
        {
          id: String(Date.now()),
          type: 'gift',
          text: `🎁 ${user.name} পাঠালেন ${giftQuantity}টি ${item.emoji} ${item.name}`,
          sender: user.name,
        },
      ]);

      setGiftOverlay({
        emoji: item.emoji,
        text: `🎁 ${user.name} পাঠালেন ${giftQuantity}টি ${item.emoji} ${item.name}`,
      });
      setTimeout(() => setGiftOverlay(null), 3000);

      setGiftStatus(`✅ সফল! ${sentCount} জনকে ${giftQuantity}টি করে ${item.name} পৌঁছেছে।`);
      setTimeout(() => {
        setShowGiftModal(false);
        setGiftStatus('');
      }, 1200);
    } catch (e: any) {
      console.error('Gift error:', e);
      setGiftStatus(e instanceof Error ? `❌ ${e.message}` : '❌ গিফট পাঠানো যায়নি।');
    } finally {
      setGiftBusy(false);
    }
  }

  const handleCopyId = () => {
    navigator.clipboard.writeText(room.id);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const backgroundAsset=mediaAssets.find(a=>a.kind==='room_background'&&a.id===(roomProfileOpen?roomBackgroundDraft:(room as any).customBackgroundId));
  const currentThemeBg = backgroundAsset?`linear-gradient(#0003,#0006),url("${backgroundAsset.image}") center/cover`: roomThemes[Number(roomThemeDraft !== undefined && roomProfileOpen ? roomThemeDraft : (room.th || 0)) % roomThemes.length];

  const roomAdvancedTools=<>
        <label className="room-action-status"><SlidersHorizontal size={14} style={{display:'inline',verticalAlign:'-2px'}} /> ভয়েস ইফেক্ট <select aria-label="ভয়েস ইফেক্ট" value={voiceEffect} disabled={voice.effectsAvailable===false} onChange={e=>setVoiceEffect(e.target.value as VoiceEffect)} style={{marginLeft:8,padding:10,borderRadius:10,background:'#2e153f',color:'#fff'}}><option value="normal">স্বাভাবিক</option><option value="radio">রেডিও</option><option value="warm">নরম / উষ্ণ</option><option value="echo">ইকো</option></select><small style={{display:'block',marginTop:6}}>{voice.effectsAvailable===false?'এই ডিভাইসে ইফেক্ট চালু হয়নি; স্বাভাবিক ভয়েস চলবে।':'মাইক চালু করলে অন্যরা এই ইফেক্টে আপনার কথা শুনবেন।'}</small></label>
        {voice.audioBlocked&&<button className="b mx-3" onClick={()=>{voice.unlock();setIsRoomSoundOn(true)}}><Volume2 size={15} style={{display:'inline',verticalAlign:'-2px'}} /> কথা শুনতে এখানে চাপুন</button>}
        <div className="room-utility-row"><LanguagePicker/><details className="room-voice-status" open={Boolean(voice.diagnostic)}><summary><Mic size={13} style={{display:'inline',verticalAlign:'-2px'}} /> ভয়েস সংযোগ ও সহায়তা</summary><p className="text-xs text-[#ffe9a8]" role="status">{roomReady?voice.status:'রুমের সংযোগ তৈরি হচ্ছে…'}</p><p className="text-xs" data-no-translate>Mic: {Math.round(voice.micLevel*100)}% · Remote audio: {voice.remoteAudioCount} · {voice.connectionState}{voice.diagnostic?` · Code: ${voice.diagnostic}`:''}</p><button className="b" onClick={()=>{voice.unlock();setIsRoomSoundOn(true)}}><Volume2 size={14} style={{display:'inline',verticalAlign:'-2px'}} /> কথা শুনতে অডিও চালু করুন</button>{voice.diagnostic==='STALE_APP'&&<button className="b" onClick={()=>window.location.reload()}>↻ আপডেট লোড করুন</button>}<button className="b" onClick={()=>void voice.reconnect()}>↻ ভয়েস আবার সংযোগ করুন</button></details><button className="back-card" onClick={()=>void followRoom()}>{isFollowed?"♥ রুম ফলো করা আছে":"♡ রুম ফলো করুন"}</button>{seatedIndex!==null&&<button className="b" disabled={seatBusy} onClick={()=>void handleSeatClick(seatedIndex)}>সিট ছেড়ে উঠুন</button>}</div>
  </>;
  return (
    <div className="rv reference-room fixed inset-0 z-40 flex flex-col justify-between overflow-hidden select-none pt-safe pb-safe" style={{background: currentThemeBg}}>
      <div className="rg-rays" aria-hidden="true" style={{position:'absolute',inset:0,pointerEvents:'none'}} />
      <div className="rg-sparkle-field" aria-hidden="true" style={{position:'absolute',inset:0,pointerEvents:'none'}} />
      <div aria-hidden="true" style={{position:'absolute',inset:0,pointerEvents:'none',background:'radial-gradient(ellipse 80% 55% at 50% 0%, rgba(255,215,110,0.30), transparent 65%), linear-gradient(180deg, rgba(20,4,31,0.22), transparent 32%, rgba(20,4,31,0.55))'}} />
      <header className="room-reference-header relative z-10">
        <div className="room-header-line"><button className="room-title-pill" onClick={()=>setRoomProfileOpen(true)}><MediaAvatar avatar={room.photoURL||room.cv} size={42}/><span><b>{room.name}</b><small>রুমের তথ্য দেখুন ›</small></span></button><div className="room-header-actions"><button title="রুমের সেটিংস" aria-label="রুমের সেটিংস" onClick={()=>setRoomProfileOpen(true)}><Settings size={18} /></button><button title="অডিও চালু/বন্ধ" onClick={()=>{voice.unlock();setIsRoomSoundOn(!isRoomSoundOn)}}>{isRoomSoundOn?<Volume2 size={18} />:<VolumeX size={18} />}</button><button title="রুম মিনিমাইজ" onClick={onMinimize}>⌄</button><button title="রুম থেকে ফিরুন" onClick={onLeaveRoom}>✕</button></div></div>
        <div className="room-header-line"><button className="room-value-pill rg-gold-text" onClick={()=>setRoomProfileOpen(true)}><Trophy size={15} style={{display:'inline',verticalAlign:'-2px'}} /> {roomCoinTotal.toLocaleString()} ›</button><div className="room-header-members">{liveMembers.slice(0,2).map(m=><button key={m.uid} onClick={()=>onOpenUsers(m.uid)}><MediaAvatar avatar={m.avatar} size={30}/></button>)}<button onClick={()=>setRoomProfileOpen(true)}>{liveMembers.length} জন</button><button title="রুমের আরও অপশন" onClick={()=>setMoreOpen(true)}>⋯</button></div></div>
      </header>

      {/* Center Seats Grid (.sg3, .s3w, .s3, .nm3, .sc3) */}
      <div className="room-stage relative z-10 flex-1 overflow-hidden px-3 py-2 flex flex-col">
        <RoomGiftFlights roomId={room.id} onGift={event=>{setRoomCoinTotal(p=>p+event.cost);setChatMessages(p=>[...p,{id:event.id,type:'gift',sender:event.senderName,text:`${event.senderName} → ${event.receiverName} (ID ${event.receiverPublicId}): ${event.quantity}টি ${event.giftName} · ${event.cost} কয়েন`}])}}/>
        
        {seatBusy&&<p className="room-action-status" role="status">সিট সেভ হচ্ছে…</p>}{seatError&&<p role="status">{seatError}</p>}

        {roomEntry&&(mediaAssets.find(a=>a.id===roomEntry.customEntryId)?<EntryMedia key={roomEntry.uid+roomEntry.at} image={mediaAssets.find(a=>a.id===roomEntry.customEntryId)!.image} name={roomEntry.name}/>:<RoomWelcome key={roomEntry.uid+roomEntry.at} name={roomEntry.name} avatar={roomEntry.avatar}/>) }
        <div className={`sg3 ${seatCount===5?'seats-5':seatCount===10?'seats-10':seatCount===20?'seats-20':seatCount%4===2?'center-first':''}`} style={{gridTemplateColumns:seatCount===5?'repeat(4,minmax(0,1fr))':seatCount===10||seatCount===15||seatCount===20?'repeat(5,minmax(0,1fr))':'repeat(4,minmax(0,1fr))'}}>
          {liveSeats.map((seat, idx) => {
            const isUserSeatedHere = seatedIndex === idx;
            const isSpeaking = (isUserSeatedHere && isMicOn) || (voice.speakers.includes(seat?.uid) && !roomControls[seat?.uid]?.muted);
            const isHostSeat = idx === 0 || seat?.uid === room.hostId;
            const isVipSeat = Number((seat as any)?.svip || 0) > 0;
            const cols = seatCount === 5 ? 4 : (seatCount === 10 || seatCount === 15 || seatCount === 20 ? 5 : 4);
            const col = idx % cols;
            const centre = (cols - 1) / 2;
            const depth = 1 - Math.abs(col - centre) / (cols / 2);
            return (
              <div key={idx} className={`s3w${isHostSeat ? ' rg-throne' : ''}`} style={isHostSeat ? {transform:'scale(1.1)',zIndex:2} : {transform:`scale(${0.96 + depth * 0.06}) translateY(${(1 - depth) * 6}px)`}} onClick={() => {
                if (seat?.uid && seat.uid !== myUid) {
                  setSelectedSeatUser({ ...seat, seatIndex: idx });
                } else {
                  void handleSeatClick(idx);
                }
              }}>
                <button className="sr-only" aria-label={`সিট ${idx+1}`} onClick={e=>{e.stopPropagation();if(seat?.uid&&seat.uid!==myUid)setSelectedSeatUser({...seat,seatIndex:idx});else void handleSeatClick(idx)}}>সিট {idx+1}</button>{canLockSeats&&<button className="seat-edit-trigger" aria-label={`সিট ${idx+1} পরিচালনা`} onClick={e=>{e.stopPropagation();setSeatAction(idx)}}><Settings size={12} /></button>}{isHostSeat && <span className="rg-crown" aria-hidden="true" title="হোস্ট"><Crown size={20} color="#ffd452" /></span>}<div data-gift-uid={seat?.uid} data-gift-seat={seat?.uid?'true':undefined} className={`s3 rg-seat ${lockedSeats.includes(idx)?'seat-is-locked':''} ${seat ? 'on' : ''} ${isSpeaking ? 'talk speaking' : ''}`}>{isSpeaking && <span className="rg-pulse-ring" aria-hidden="true" />}
                  {lockedSeats.includes(idx)&&seat&&<small className="seat-lock-badge"><Lock size={11} /></small>}{seat ? (
                    <span className={isVipSeat ? 'rg-avatar-ring' : undefined} style={{display:'inline-flex',borderRadius:'50%'}}><MediaAvatar avatar={seat.avatar} frame={mediaAssets.find(a=>a.id===(activeRankingAward(seat)?.frameId||seat.customFrameId))?.image} size={isHostSeat ? 64 : 48}/></span>
                  ) : (
                    <span className="neon-mic-icon">{lockedSeats.includes(idx)?<Lock size={20} />:<Mic size={20} />}</span>
                  )}
                </div>
                <div className={`nm3${isHostSeat ? ' rg-gold-text' : ''}`} style={{ color: isUserSeatedHere ? '#ffe9a8' : '#fff' }}>
                  {seat ? `${seat.name}${seat.uid===room.hostId?' · মালিক':roomRoles[seat.uid]?.role==='admin'?' · অ্যাডমিন':''}` : `${lockedSeats.includes(idx)?'লক':'মাইক'} ${idx + 1}`} 
                </div>
                <small hidden={seatPolicyReady&&!lockedSeats.includes(idx)} className={"seat-availability "+(seatPolicyReady?lockedSeats.includes(idx)?'locked':'unlocked':'checking')}>{!seatPolicyReady?'Checking…':lockedSeats.includes(idx)?<><Lock size={10} style={{display:'inline',verticalAlign:'-1px'}} /> Locked</>:<><Unlock size={10} style={{display:'inline',verticalAlign:'-1px'}} /> Unlocked</>}</small><span className="sc3 rg-gold-text"><Coins size={12} style={{display:'inline',verticalAlign:'-2px'}} /> {isUserSeatedHere ? Number((user as any).giftReceivedCoins || 0).toLocaleString() : Number(seat?.giftReceivedCoins||0).toLocaleString()}</span>
              </div>
            );
          })}
        </div>

        {/* Live Chat Container (.ct3, .ctb, #ch3) */}
        <div className="ct3 rg-card" style={{ maxHeight: '215px', background: 'rgba(0,0,0,0.5)', borderRadius: '20px', padding: '8px 10px', border: '1px solid rgba(212,160,23,0.55)' }}>
          {/* Tabs */}
          <div className="ctb">
            {(['All', 'Chat', 'Gift', 'Notice'] as const).map(tab => (
              <span
                key={tab}
                className={activeChatTab === tab ? 'on' : ''}
                onClick={() => setActiveChatTab(tab)}
              >
                {tab}
              </span>
            ))}
          </div>

          {/* Messages */}
          <div id="ch3" ref={chatScrollRef}>
            {chatMessages
              .filter(m => activeChatTab === 'All' || activeChatTab.toLowerCase() === m.type)
              .map(m => (
                <p key={m.id} className={`${m.type} rg-chat-bubble`}>
                  <span className="lb3">{m.type === 'gift' ? 'GIFT' : m.type === 'notice' ? 'NOTICE' : 'LV.5'}</span>
                  <b style={{ color: 'var(--g)', marginRight: '4px' }}>{m.sender}:</b>
                  <span data-no-translate="true">{m.text}</span>
                </p>
              ))}
          </div>
        </div>
      </div>

      {chatOpen&&<form className="ref-chat-form relative z-20 mx-3" onSubmit={handleSendMessage}><input autoFocus maxLength={1000} placeholder="রুমে কিছু বলুন…" value={inputText} onChange={e=>setInputText(e.target.value)}/><button type="submit" disabled={chatBusy}>{chatBusy?'সেভ হচ্ছে…':'পাঠান'}</button><button type="button" aria-label="চ্যাট বন্ধ" onClick={()=>setChatOpen(false)}>✕</button></form>}
      <button className="room-event-shortcut" aria-label="ইভেন্ট ও পুরস্কার" onClick={()=>setEventsOpen(true)} style={{background:'linear-gradient(135deg,#ffe9a8,#d4a017 55%,#8a5a12)',color:'#14041f'}}>{mediaAssets.find(a=>a.kind==='room_event_banner')?<img src={mediaAssets.find(a=>a.kind==='room_event_banner')!.image} alt="ইভেন্ট"/>:<span><Trophy size={20} /></span>}<small>ইভেন্ট</small></button>
      {eventsOpen&&<div className="room-sheet-overlay"><section className="room-more-card"><header><h3><Trophy size={16} style={{display:'inline',verticalAlign:'-2px'}} /> ইভেন্ট ও পুরস্কার</h3><button className="back-card" onClick={()=>setEventsOpen(false)}>✕ বন্ধ</button></header><EventCenter/></section></div>}
      {toolsOpen&&<div className="room-sheet-overlay"><section className="room-more-card"><header><h3>ভয়েস ও রুমের টুলস</h3><button className="back-card" onClick={()=>setToolsOpen(false)}>✕ বন্ধ</button></header>{roomAdvancedTools}</section></div>}
      <button className="room-wallet-orb rg-gold-btn" aria-label="রুম থেকে ওয়ালেট খুলুন" onClick={onOpenWallet} style={{background:'linear-gradient(135deg,#ffe9a8,#d4a017 55%,#8a5a12)',color:'#14041f'}}><Coins size={20} /><small>ওয়ালেট</small></button>
      <nav className="room-bottom-controls rg-glass-pill" aria-label="রুমের অ্যাকশন">
        <button onClick={()=>setChatOpen(x=>!x)}><span><MessageCircle size={20} /></span><small>চ্যাট</small></button>
        <button disabled={micBusy} className={voice.speaking?'mic-on rg-mic-orb':'rg-mic-orb'} onClick={()=>void handleMicToggle()}><span>{voice.speaking?<Mic size={22} />:<MicOff size={22} />}</span><small>{micBusy?'চালু হচ্ছে…':'মাইক'}</small></button>
        <button onClick={()=>setShowReactionModal(x=>!x)}><span><Smile size={20} /></span><small>ইমো</small></button>
        <button onClick={()=>onOpenMessages?onOpenMessages():setMoreOpen(true)}><span><Mail size={20} /></span><small>মেইল</small></button>
        <button onClick={()=>setShowGameDrawer(true)}><span><Gamepad2 size={20} /></span><small>গেম</small></button>
        <button className="gift rg-gift-btn" onClick={()=>{setGiftRecipients([]);setSelectedGiftIndex(0);setGiftQuantity(1);setGiftStatus('');setShowGiftModal(true)}}><span><Gift size={22} /></span><small>গিফট</small></button>
      </nav>

      {/* Seat Occupant Action Dialog */}
      {selectedSeatUser && (
        <div className="ref-overlay" style={{ zIndex: 110 }}>
          <section className="ref-seat-dialog">
            <div className="flex justify-center mb-1">
              <MediaAvatar avatar={selectedSeatUser.avatar} size={54} />
            </div>
            <h3>{selectedSeatUser.name}</h3>
            <p>ID: {selectedSeatUser.id || selectedSeatUser.uid} · সিট {selectedSeatUser.seatIndex + 1}</p>
            <button onClick={() => {
              setGiftRecipients([selectedSeatUser.uid]);
              setSelectedSeatUser(null);
              setShowGiftModal(true);
            }}>
              <Gift size={15} style={{display:'inline',verticalAlign:'-2px'}} /> এই ইউজারকে গিফট পাঠান
            </button>
            <button onClick={() => {
              const uid = selectedSeatUser.uid;
              setSelectedSeatUser(null);
              onOpenUsers(uid);
            }}>
              <User size={15} style={{display:'inline',verticalAlign:'-2px'}} /> প্রোফাইল দেখুন
            </button>
            <button className="secondary" onClick={() => setSelectedSeatUser(null)}>
              বাতিল
            </button>
          </section>
        </div>
      )}

      {seatAction!==null&&<div className="ref-overlay"><section className="ref-seat-dialog"><h3>একটি অ্যাকশন বেছে নিন</h3><p>মাইক {seatAction+1} · {lockedSeats.includes(seatAction)?'লক করা':'খোলা'}</p><button disabled={!seatPolicyReady||seatBusy||lockedSeats.includes(seatAction)&&seatedIndex!==seatAction||!!liveSeats[seatAction]&&liveSeats[seatAction].uid!==myUid} onClick={()=>{void handleSeatClick(seatAction);setSeatAction(null)}}>{seatedIndex===seatAction?'সিট ছেড়ে উঠুন':'মাইকে বসুন'}</button>{canLockSeats&&<><button disabled={policyBusy} onClick={()=>{void toggleSeatLock(seatAction);setSeatAction(null)}}>{lockedSeats.includes(seatAction)?'আনলক করুন':'লক করুন'}</button><button disabled={policyBusy} onClick={()=>void lockAllSeats()}>{lockedSeats.length===seatCount?'সব আনলক করুন':'সব লক করুন'}</button></>}<button onClick={()=>setSeatAction(null)}>বাতিল</button></section></div>}

      {/* Floating Reaction Animation Overlay */}
      {floatingParticles.map(p => (
        <div
          key={p.id}
          style={{ left: `${p.x}%` }}
          className="absolute bottom-24 text-4xl pointer-events-none animate-bounce z-50 transition-all"
        >
          {p.emoji}
        </div>
      ))}

      {/* Large Gift Notification Banner */}
      {giftOverlay && (
        <div className="fixed top-24 left-1/2 -translate-x-1/2 z-50 bg-gradient-to-r from-[#ffe9a8] via-[#d4a017] to-[#8a5a12] px-6 py-2.5 rounded-full border-2 border-[#fff6d8] shadow-2xl flex items-center gap-3 animate-bounce">
          <span className="rg-gift-btn" style={{display:'flex',alignItems:'center',justifyContent:'center',width:48,height:48,borderRadius:'50%',background:'linear-gradient(135deg,#ffe9a8,#d4a017 55%,#8a5a12)',flexShrink:0}}><Gift size={26} color="#14041f" /></span>
          <span className="font-black text-[#14041f] text-sm drop-shadow">{giftOverlay.text}</span>
        </div>
      )}

      {policyOpen&&<div className="room-sheet-overlay"><section className="seat-policy-sheet"><header className="flex justify-between items-center"><h3><Settings size={16} style={{display:'inline',verticalAlign:'-2px'}} /> রুম পরিচালনা</h3><button className="back-card" onClick={()=>setPolicyOpen(false)}>‹ ফিরে যান</button></header><p className="text-xs text-[#cdbfa8] my-3">লক করা খালি সিটে কেউ বসতে পারবেন না। আগে বসে থাকা ইউজার থাকবেন; তাঁকে সরাতে আলাদা কন্ট্রোল ব্যবহার করুন।</p><article className="seat-policy-card"><h3><Mic size={16} style={{display:'inline',verticalAlign:'-2px'}} /> সিট লক / আনলক</h3><div className="seat-lock-grid">{Array.from({length:seatCount},(_,i)=><button key={i} disabled={!canLockSeats||policyBusy} className={lockedSeats.includes(i)?'locked':''} onClick={()=>void toggleSeatLock(i)}><span>{lockedSeats.includes(i)?<Lock size={18} />:<Mic size={18} />}</span><b>সিট {i+1}</b><small>{lockedSeats.includes(i)?'লক':'খোলা'}</small></button>)}</div>{!canLockSeats&&<p className="text-xs mt-3">সিট লকের অনুমতি কেবল ওনার বা অনুমতিপ্রাপ্ত অ্যাডমিনের।</p>}</article>{isCurrentUserHost&&<article className="seat-policy-card"><h3><Crown size={16} style={{display:'inline',verticalAlign:'-2px'}} /> ইউজার ID দিয়ে অ্যাডমিন দিন</h3><div className="flex gap-2"><input className="in min-w-0 flex-1" inputMode="numeric" placeholder="ইউজার ID" value={adminId} onChange={e=>setAdminId(e.target.value)}/><button disabled={policyBusy} className="b g" onClick={()=>void findAdmin()}>অ্যাডমিন দিন</button></div><p className="text-xs mt-2">ইউজার রুমের বাইরে থাকলেও নিবন্ধিত ID দিয়ে অ্যাডমিন দিতে পারবেন।</p></article>}{canModerate&&<article className="seat-policy-card"><h3><Shield size={16} style={{display:'inline',verticalAlign:'-2px'}} /> ইউজার ও অ্যাডমিনের অনুমতি</h3><select className="in w-full" value={policyTarget} onChange={e=>setPolicyTarget(e.target.value)}><option value="">ইউজার বেছে নিন</option>{Array.from(new Set([...liveMembers.map(m=>m.uid),...Object.keys(roomRoles),...Object.keys(roomControls)])).filter(uid=>uid!==room.hostId&&(isCurrentUserHost||roomRoles[uid]?.role!=='admin')).map(uid=><option key={uid} value={uid}>{liveMembers.find(m=>m.uid===uid)?.name||policyUsers[uid]?.name||'ইউজার'} · {liveMembers.find(m=>m.uid===uid)?.id||policyUsers[uid]?.id||'আইডি লোড হচ্ছে'}{roomRoles[uid]?.role==='admin'?' · অ্যাডমিন':''}</option>)}</select>{policyTarget&&<div className="policy-action-grid">{isCurrentUserHost&&<><button className="back-card" onClick={()=>void policyAction('admin')}><Crown size={14} style={{display:'inline',verticalAlign:'-2px'}} /> অ্যাডমিন দিন</button><button className="back-card" onClick={()=>void policyAction('user')}>অ্যাডমিন সরান</button>{roomRoles[policyTarget]?.role==='admin'&&<button className="back-card" onClick={()=>void policyAction(roomRoles[policyTarget]?.canLockSeats?'no-lock-permission':'lock-permission')}>{roomRoles[policyTarget]?.canLockSeats?'সিট লকের অনুমতি বন্ধ':<><KeyRound size={13} style={{display:'inline',verticalAlign:'-2px'}} /> সিট লকের অনুমতি দিন</>}</button>}</>}<button className="back-card" onClick={()=>void policyAction('mute')}><MicOff size={14} style={{display:'inline',verticalAlign:'-2px'}} /> মাইক বন্ধ</button><button className="back-card" onClick={()=>void policyAction('block')}><Ban size={14} style={{display:'inline',verticalAlign:'-2px'}} /> রুম থেকে সরান</button><button className="back-card" onClick={()=>void policyAction('clear')}>মাইক / প্রবেশ চালু</button></div>}</article>}<p className="text-sm text-[#ffe9a8] mt-3" role="status">{policyStatus}</p></section></div>}

      {roomProfileOpen&&<div className="room-sheet-overlay"><section className="room-profile-card"><button className="back-card" onClick={()=>setRoomProfileOpen(false)}>‹ ফিরে যান</button><h2 data-no-translate="true"><Home size={18} style={{display:'inline',verticalAlign:'-2px'}} /> {room.name}</h2><button className="back-card" onClick={()=>void followRoom()}>{isFollowed?'♥ Following room':'♡ Follow room'}</button><p>ID: {(room as any).publicId||room.id}</p>{isCurrentUserHost&&<><ProfilePhotoEditor roomId={room.id}/><div className="room-settings-section"><h3>সিট সংখ্যা পরিবর্তন (Seat Count)</h3><div className="flex flex-wrap gap-2 my-2.5">{[5,8,10,12,15,16,20].map(cnt=><button key={cnt} type="button" className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all ${roomSeatCountDraft===cnt?'bg-amber-400 text-slate-950 shadow-md shadow-amber-400/40 scale-105':'bg-white/10 text-white hover:bg-white/20'}`} onClick={()=>setRoomSeatCountDraft(cnt)}>{cnt} সিট ({cnt} Seats)</button>)}</div><p className="text-xs text-[#cdbfa8]">রুমের সিট সংখ্যা পছন্দ করুন। সেভ করলে রুমে তৎক্ষণাৎ নতুন সিট লেআউট তৈরি হবে।</p></div><div className="room-settings-section"><h3>রুমের থিম (Room Theme)</h3><div className="grid grid-cols-4 gap-2 my-2.5">{roomThemeDetails.map((theme,i)=><button key={theme.id} type="button" className={`h-16 rounded-xl border-2 flex flex-col items-center justify-center p-1 relative transition-all ${roomThemeDraft===i?'border-amber-400 scale-105 shadow-lg shadow-amber-400/30 ring-2 ring-amber-300':'border-white/20 opacity-80 hover:opacity-100'}`} style={{background:theme.bg}} onClick={()=>{setRoomThemeDraft(i);setRoomBackgroundDraft('')}}>{roomThemeDraft===i&&<span className="absolute top-1 right-1 text-xs text-amber-300 font-black">✓</span>}<small className="text-[10px] text-white font-bold drop-shadow leading-tight text-center">{theme.name}</small></button>)}</div><p className="text-xs text-[#cdbfa8]">থিম ক্লিক করে প্রিভিউ দেখুন এবং প্রোফাইল সেভ করুন।</p></div><div className="room-settings-section"><h3>গ্যালারির রুম ব্যাকগ্রাউন্ড</h3><div className="room-background-options"><button type="button" aria-pressed={!roomBackgroundDraft} onClick={()=>setRoomBackgroundDraft('')}>সাধারণ থিম</button>{mediaAssets.filter(a=>a.kind==='room_background').map(a=><button key={a.id} type="button" aria-pressed={roomBackgroundDraft===a.id} onClick={()=>setRoomBackgroundDraft(a.id)}><img src={a.image} alt={a.name}/><small>{a.name}</small></button>)}</div></div><label className="room-lock-toggle"><input type="checkbox" checked={roomLockedDraft} onChange={e=>setRoomLockedDraft(e.target.checked)}/><span>{roomLockedDraft?<><Lock size={13} style={{display:'inline',verticalAlign:'-2px'}} /> Room locked</>:<><Unlock size={13} style={{display:'inline',verticalAlign:'-2px'}} /> Room unlocked</>}</span></label><p>Save to apply. Locked rooms allow the owner, room admins and existing members.</p><label className="block text-sm my-3">রুমের নাম<input maxLength={80} className="in w-full" value={roomNameDraft} onChange={e=>setRoomNameDraft(e.target.value)}/></label><label className="block text-sm my-3">পরিচিতি / ঘোষণা<textarea maxLength={500} className="in w-full" value={roomAnnDraft} onChange={e=>setRoomAnnDraft(e.target.value)}/></label><p role="status" className="room-settings-feedback">{seatError}</p><button disabled={roomSaveBusy||!roomNameDraft.trim()} className="back-card" onClick={()=>void saveRoomProfile()}>{roomSaveBusy?'সেভ হচ্ছে…':'প্রোফাইল সেভ করুন'}</button></>}<div className="room-info-grid"><div>Room Value<b>{roomCoinTotal.toLocaleString()}</b></div><div>Members<b>{liveMembers.length}</b></div></div><h3><Megaphone size={15} style={{display:'inline',verticalAlign:'-2px'}} /> Announcement</h3><p>{room.ann||'সবাইকে স্বাগতম!'}</p><h3>রুমের সদস্য</h3>{liveMembers.map(m=><button className="back-card" key={m.uid} onClick={()=>{setRoomProfileOpen(false);onOpenUsers(m.uid)}}>{m.name} · ID {m.id}</button>)}</section></div>}
      {moreOpen&&<div className="room-sheet-overlay"><section className="room-more-card"><header className="flex justify-between"><h3><Sparkles size={16} style={{display:'inline',verticalAlign:'-2px'}} /> More</h3><button className="back-card" onClick={()=>setMoreOpen(false)}>‹ ফিরে যান</button></header><div className="room-info-grid">{[[<SlidersHorizontal key="t1" size={20} />,'ভয়েস ও রুমের টুলস',()=>setToolsOpen(true)],[<Gamepad2 key="t2" size={20} />,'Games',()=>setShowGameDrawer(true)],[<Home key="t3" size={20} />,'Room Profile',()=>setRoomProfileOpen(true)],[<Gift key="t4" size={20} />,'Gift',()=>setShowGiftModal(true)],[<Volume2 key="t5" size={20} />,'Audio',()=>{voice.unlock();setIsRoomSoundOn(true)}],[<Coins key="t6" size={20} />,'Wallet',onOpenWallet],[<Settings key="t7" size={20} />,'Settings',()=>setPolicyOpen(true)]].map(([icon,label,action])=><button className="room-tool" key={String(label)} onClick={()=>{setMoreOpen(false);(action as ()=>void)()}}><span>{icon as React.ReactNode}</span>{String(label)}</button>)}</div></section></div>}
      {/* In-Room Game Drawer Modal */}
      {showGameDrawer && (
        <div className="fixed inset-0 z-50 bg-black/80 flex items-end justify-center p-0">
          <div className="w-full max-w-md bg-gradient-to-b from-[#2e153f] via-[#1e0729] to-[#14041f] border-t-2 border-[#d4a017]/60 rounded-t-3xl p-4 text-white max-h-[80vh] flex flex-col">
            <div className="flex justify-between items-center pb-2 border-b border-white/10 mb-3">
              <h3 className="font-black text-base text-amber-300 flex items-center gap-1.5">
                <Gamepad2 size={18} /> রুমের ভিতর গেম খেলুন (Play in Room)
              </h3>
              <button onClick={() => setShowGameDrawer(false)} className="back-card">‹ ফিরে যান</button>
            </div>
            <p className="text-xs text-[#cdbfa8] mb-3">
              গেম চলাকালীন আপনি রুমের ভেতরেই থাকবেন এবং যেকোনো সময় গেমে বাজি ধরে কয়েন জিততে পারবেন!
            </p>

            <div className="room-game-grid grid grid-cols-3 gap-2.5 overflow-y-auto flex-1 pb-4">
              {ROOM_GAMES.map(g => (
                <button
                  key={g.id}
                  onClick={() => {
                    setShowGameDrawer(false);
                    onOpenGame(g.id);
                  }}
                  className={`bg-gradient-to-br ${g.bg} p-3 rounded-2xl border border-white/15 flex flex-col items-center justify-between aspect-square active:scale-95 transition-all shadow-lg text-center`}
                >
                  <span className="text-4xl drop-shadow mb-1">{g.icon}</span>
                  <div>
                    <h4 className="font-black text-xs text-white">{g.name}</h4>
                    <p className="text-[10px] text-[#cdbfa8] mt-0.5 leading-tight">{g.desc}</p>
                  </div>
                  <span className="text-[10px] font-bold text-amber-300 bg-black/40 px-2 py-0.5 rounded-full mt-1">
                    ▶ খেলুন
                  </span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Real-time In-Room Gift Modal Drawer */}
      {showGiftModal && (
        <div className="fixed inset-0 z-50 bg-black/80 flex items-end justify-center p-0" data-gift-dialog="true">
          <div className="w-full max-w-md bg-gradient-to-b from-[#2e153f] to-[#14041f] border-t-2 border-[#d4a017]/70 rounded-t-3xl p-4 text-white max-h-[85vh] flex flex-col">
            <div className="flex justify-between items-center pb-2 border-b border-white/10 mb-2">
              <h3 className="font-black text-base text-[#ffe9a8] flex items-center gap-1.5">
                <Gift size={18} /> রিয়েল-টাইম গিফট পাঠান (Live Gift)
              </h3>
              <button onClick={() => setShowGiftModal(false)} className="back-card">‹ ফিরে যান</button>
            </div>

            {/* Recipient Selection */}
            <div className="mb-2">
              <div className="flex items-center justify-between text-xs mb-1.5">
                <span className="text-[#ffe9a8] font-bold">প্রাপক বেছে নিন:</span>
                <button 
                  type="button"
                  className="text-xs text-[#ffe9a8] font-bold underline"
                  onClick={() => {
                    const allUids = liveSeats.filter(s => s?.uid && s.uid !== myUid).map(s => s.uid);
                    if (allUids.length === giftRecipients.length) setGiftRecipients([]);
                    else setGiftRecipients(allUids);
                  }}
                >
                  {giftRecipients.length === 0 ? 'সব সিটের মেম্বার' : 'মুছুন'}
                </button>
              </div>
              <div className="flex gap-2 overflow-x-auto py-1">
                {liveSeats.map((seat, idx) => {
                  if (!seat?.uid) return null;
                  const isSelected = giftRecipients.includes(seat.uid);
                  return (
                    <button
                      key={idx}
                      type="button"
                      className={`shrink-0 flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs transition-all ${
                        isSelected 
                          ? 'bg-[#d4a017] text-[#2a1500] border border-[#ffe9a8] shadow-md shadow-[#8a5a12]/40' 
                          : 'bg-white/10 text-gray-300 border border-white/10'
                      }`}
                      onClick={() => {
                        setGiftRecipients(prev => 
                          prev.includes(seat.uid) ? prev.filter(u => u !== seat.uid) : [...prev, seat.uid]
                        );
                      }}
                    >
                      <MediaAvatar avatar={seat.avatar} size={20} />
                      <span className="max-w-[70px] truncate">{seat.name}</span>
                      <small className="opacity-75">#{idx + 1}</small>
                    </button>
                  );
                })}
                {liveMembers.filter(m => m.uid !== myUid && !liveSeats.some(s => s?.uid === m.uid)).map(m => {
                  const isSelected = giftRecipients.includes(m.uid);
                  return (
                    <button
                      key={m.uid}
                      type="button"
                      className={`shrink-0 flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs transition-all ${
                        isSelected 
                          ? 'bg-[#d4a017] text-[#2a1500] border border-[#ffe9a8] shadow-md shadow-[#8a5a12]/40' 
                          : 'bg-white/10 text-gray-300 border border-white/10'
                      }`}
                      onClick={() => {
                        setGiftRecipients(prev => 
                          prev.includes(m.uid) ? prev.filter(u => u !== m.uid) : [...prev, m.uid]
                        );
                      }}
                    >
                      <MediaAvatar avatar={m.avatar} size={20} />
                      <span className="max-w-[70px] truncate">{m.name}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Gifts Grid */}
            <div className="grid grid-cols-4 gap-2 mb-3 overflow-y-auto max-h-[30vh]">
              {allAvailableGifts.map((g, i) => (
                <button
                  key={i}
                  type="button"
                  onClick={() => setSelectedGiftIndex(i)}
                  className={`border rounded-2xl p-2 flex flex-col items-center justify-center transition-all ${
                    selectedGiftIndex === i
                      ? 'bg-gradient-to-b from-[#ffe9a8] to-[#d4a017] text-[#2a1500] border-[#ffe9a8] shadow-lg shadow-[#8a5a12]/40 scale-105'
                      : 'bg-white/5 hover:bg-white/10 border-white/10'
                  }`}
                >
                  <span className="mb-0.5 text-amber-300 flex">{React.createElement(GIFT_ICONS[i] ?? Gift, { size: 30 })}</span>
                  <span className="font-bold text-xs truncate max-w-full">{g.name}</span>
                  <span className="text-[10px] text-amber-300 font-bold mt-0.5 flex items-center gap-0.5"><Coins size={11} /> {g.cost.toLocaleString()}</span>
                </button>
              ))}
            </div>

            {/* Quantity Selector & Cost Summary */}
            <div className="space-y-2 border-t border-white/10 pt-2.5">
              <div className="flex items-center justify-between text-xs">
                <span className="text-[#ffe9a8]">সংখ্যা বেছে নিন:</span>
                <div className="flex gap-1.5">
                  {[1, 7, 77, 177, 777].map(num => (
                    <button
                      key={num}
                      type="button"
                      className={`px-2 py-0.5 rounded-lg text-xs font-bold transition-all ${
                        giftQuantity === num ? 'bg-amber-400 text-slate-950' : 'bg-white/10 text-white hover:bg-white/20'
                      }`}
                      onClick={() => setGiftQuantity(num)}
                    >
                      {num}
                    </button>
                  ))}
                </div>
              </div>

              {giftStatus && (
                <p className="text-xs text-center font-bold text-[#ffe9a8] bg-[#8a5a12]/30 p-1.5 rounded-lg border border-[#d4a017]/60">
                  {giftStatus}
                </p>
              )}

              <div className="flex items-center justify-between bg-black/40 p-2.5 rounded-xl border border-white/10">
                <div>
                  <small className="text-gray-400 block text-[10px]">মোট খরচ:</small>
                  <b className="text-amber-300 text-sm flex items-center gap-1">
                    <Coins size={14} /> {((allAvailableGifts[selectedGiftIndex]?.cost || 0) * giftQuantity * Math.max(1, giftRecipients.length)).toLocaleString()} কয়েন
                  </b>
                </div>
                <button
                  type="button"
                  disabled={giftBusy}
                  onClick={() => void handleRealTimeGift()}
                  className="px-5 py-2 rounded-xl bg-gradient-to-r from-[#ffe9a8] via-[#d4a017] to-[#8a5a12] text-[#2a1500] font-black text-sm hover:brightness-110 active:scale-95 shadow-lg shadow-[#8a5a12]/40 disabled:opacity-50"
                >
                  {giftBusy ? 'পাঠাচ্ছে…' : <><Rocket size={14} style={{display:'inline',verticalAlign:'-2px'}} /> Send Gift</>}
                </button>
              </div>

              <div className="flex items-center justify-between text-[11px] text-gray-400 px-1">
                <span>ওয়ালেট ব্যালেন্স: <b className="text-amber-400"><Coins size={12} style={{display:'inline',verticalAlign:'-2px'}} /> {user.coins.toLocaleString()}</b></span>
                <button type="button" onClick={onOpenWallet} className="text-[#ffe9a8] underline font-bold">রিচার্জ করুন ›</button>
              </div>
            </div>
          </div>
        </div>
      )}

      {showExitConfirm&&<div className="ref-leave-overlay"><section className="ref-leave-sheet"><h3>রুম থেকে বের হবেন?</h3><div className="ref-leave-stats"><div><b>{Math.floor((Date.now()-enteredAt.current)/60000)} মিনিট</b><small>এই রুমে সময়</small></div><div><b>{liveMembers.length} জন</b><small>রুমের সদস্য</small></div></div><button className="ref-button" onClick={()=>{setShowExitConfirm(false);onMinimize()}}>রুম ছোট করে রাখুন</button><button className="ref-button blue" onClick={()=>{setShowExitConfirm(false);onLeaveRoom()}}>রুম ছেড়ে চলে যান</button><button className="ref-button secondary" onClick={()=>setShowExitConfirm(false)}>বাতিল</button></section></div>}

      {/* Reaction Picker Popup */}
      {showReactionModal && (
        <div className="absolute right-4 bottom-20 z-50 bg-[#2e153f] border border-[#d4a017]/50 p-2 rounded-2xl flex gap-2 shadow-xl">
          {REACTIONS.map(emoji => (
            <button
              key={emoji}
              onClick={() => triggerReaction(emoji)}
              className="text-2xl hover:scale-125 transition-transform active:scale-95 p-1"
            >
              {emoji}
            </button>
          ))}
        </div>
      )}
    </div>
  );
};
