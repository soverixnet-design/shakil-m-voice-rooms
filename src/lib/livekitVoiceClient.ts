import {Room,RoomEvent,Track,type RemoteAudioTrack} from 'livekit-client';

export function createLiveKitVoiceClient(config:{url:string;token:string}){
  const room=new Room();
  const listeners=new Map<string,Set<(...args:any[])=>void>>();
  const users=new Map<string,{uid:string;hasAudio:boolean;audioTrack:{play():void;setVolume(value:number):void}}>();
  const elements=new Map<string,HTMLAudioElement>();
  let publication:MediaStreamTrack|undefined;
  const emit=(name:string,...args:any[])=>listeners.get(name)?.forEach(fn=>fn(...args));
  function remove(uid:string){
    const el=elements.get(uid);
    if(el){el.pause();el.srcObject=null;el.remove();elements.delete(uid);}
    if(users.delete(uid))emit('user-left');
  }
  room.on(RoomEvent.TrackSubscribed,(track,_pub,participant)=>{
    if(track.kind!==Track.Kind.Audio)return;
    remove(participant.identity);
    const el=document.createElement('audio');el.muted=true;
    (track as RemoteAudioTrack).attach(el);
    elements.set(participant.identity,el);
    const user={uid:participant.identity,hasAudio:true,audioTrack:{
      play(){void el.play().catch(()=>emit('autoplay-failed'));},
      setVolume(value:number){el.muted=value===0;el.volume=Math.max(0,Math.min(1,value/100));}
    }};
    users.set(user.uid,user);emit('user-published',user,'audio');
  });
  room.on(RoomEvent.TrackUnsubscribed,(_track,_pub,p)=>remove(p.identity));
  room.on(RoomEvent.ParticipantDisconnected,p=>remove(p.identity));
  room.on(RoomEvent.ConnectionStateChanged,state=>emit('connection-state-change',state.toUpperCase()));
  return {provider:'livekit',get remoteUsers(){return Array.from(users.values());},
    on(name:string,fn:(...args:any[])=>void){if(!listeners.has(name))listeners.set(name,new Set());listeners.get(name)!.add(fn);},
    removeAllListeners(){listeners.clear();},
    async join(){await room.connect(config.url,config.token);},
    async leave(){try{await room.disconnect(false);}finally{for(const uid of elements.keys())remove(uid);}},
    async unlock(){await room.startAudio();},
    async publish(track:{getMediaStreamTrack():MediaStreamTrack}){
      const media=track.getMediaStreamTrack();
      await room.localParticipant.publishTrack(media,{source:Track.Source.Microphone});publication=media;
    },
    async unpublish(){if(publication){await room.localParticipant.unpublishTrack(publication,false);publication=undefined;}},
    async subscribe(){},async setClientRole(){},async renewToken(){}
  };
}
