import {createHmac} from 'node:crypto';

// Only the explicit staging room and test accounts can select this route.
export function withStagingVoice(fallback,store,env=process.env,now=Date.now){
  return async(data,uid)=>{
    if(!env.FUVY_VPS_TEST_ROOM || data.roomId!==env.FUVY_VPS_TEST_ROOM) return fallback(data,uid);
    const denied=()=>Object.assign(Error('permission-denied'),{code:'permission-denied'});
    if(!uid || !(env.FUVY_VPS_TEST_USERS||'').split(',').includes(uid))throw denied();
    const {FUVY_LIVEKIT_URL:url,FUVY_LIVEKIT_KEY:key,FUVY_LIVEKIT_SECRET:secret}=env;
    if(!/^wss:\/\/[a-z0-9.-]+\/?$/i.test(url||'') || !key || !secret || secret.length<32)throw Error('voice-not-configured');
    if(typeof data.roomId!=='string'||data.roomId.includes('/'))throw denied();
    const [user,room,control]=await Promise.all([
      store.doc('users/'+uid).get(),store.doc('rooms/'+data.roomId).get(),
      store.doc('rooms/'+data.roomId+'/controls/'+uid).get()
    ]).then(docs=>docs.map(doc=>doc.data()));
    if(!user||!room||user.currentRoomId!==data.roomId||['banned','archived'].includes(user.status)||control?.blocked)throw denied();
    const canPublish=Number.isInteger(user.roomSeat)&&user.roomSeat>=0&&user.roomSeat<(room.sc||(room.d?12:8))&&!control?.muted;
    const channel='fuvy:'+data.roomId, seconds=Math.floor(now()/1000);
    const encode=value=>Buffer.from(JSON.stringify(value)).toString('base64url');
    const body=encode({alg:'HS256',typ:'JWT'})+'.'+encode({iss:key,sub:uid,nbf:seconds-5,exp:seconds+90,
      video:{roomJoin:true,room:channel,canSubscribe:true,canPublish,canPublishSources:['microphone'],canPublishData:false}});
    const token=body+'.'+createHmac('sha256',secret).update(body).digest('base64url');
    return {provider:'livekit',url,channel,uid,token,canPublish,expiresAt:(seconds+90)*1000,epoch:1};
  };
}
