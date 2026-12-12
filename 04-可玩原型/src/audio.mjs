const MUSIC_URL=new URL('./audio/afternoon-nap.ogg',import.meta.url);
const VOICE_URLS={
  meow:new URL('./audio/cat-meow.ogg',import.meta.url),
  purr:new URL('./audio/cat-purr.ogg',import.meta.url),
};

export class GameAudio{
  constructor(settings,onError=()=>{}){
    this.settings=settings;this.onError=onError;this.unlocked=false;this.paused=false;
    this.starts=0;this.effects=0;this.error=null;
    this.voiceRequests=new Map();this.voices=new Map();this.voiceCounts={meow:0,purr:0};this.voiceBuffers=new Map();
    this.voiceBytes=new Map(Object.entries(VOICE_URLS).map(([kind,url])=>[kind,fetch(url).then(response=>response.ok?response.arrayBuffer():null).catch(()=>null)]));
    if(settings.music)this.preload();
  }
  preload(){
    if(!this.bytesPromise)this.bytesPromise=fetch(MUSIC_URL).then(response=>{
      if(!response.ok)throw Error('Music HTTP '+response.status);return response.arrayBuffer();
    }).catch(error=>{this.bytesPromise=null;this.error=error.message;throw error;});
    // Preloading must not block the puzzle, and can be retried by switching on.
    this.bytesPromise.catch(()=>{});return this.bytesPromise;
  }
  context(){
    if(!this.ctx){
      this.ctx=new(window.AudioContext||window.webkitAudioContext)();
      this.musicGain=this.ctx.createGain();this.musicGain.gain.value=0;
      this.analyser=this.ctx.createAnalyser();this.analyser.fftSize=1024;
      this.musicGain.connect(this.analyser);this.analyser.connect(this.ctx.destination);
    }
    return this.ctx;
  }
  unlock(quiet=false){
    this.unlocked=true;
    try{this.context();if(quiet){this.ctx.resume().catch(()=>{});}else this.sync();}catch(error){this.error=error.message;}
  }
  sync(){
    if(!this.ctx)return;
    if(this.paused||!this.settings.sound)this.stopVoices();
    const gain=this.musicGain.gain,now=this.ctx.currentTime;
    gain.cancelScheduledValues(now);gain.setValueAtTime(gain.value,now);
    gain.linearRampToValueAtTime(this.settings.music?this.settings.musicVolume:0,now+.045);
    const change=this.paused?this.ctx.suspend():this.ctx.resume();
    change.catch(()=>{});
    if(this.unlocked&&this.settings.music)this.ensureMusic();
  }
  async ensureMusic(){
    if(this.source||this.loading)return;
    this.loading=true;
    try{
      this.buffer??=await this.ctx.decodeAudioData((await this.preload()).slice(0));
      this.error=null;
      if(!this.settings.music)return;
      const source=this.ctx.createBufferSource();source.buffer=this.buffer;source.loop=true;
      source.connect(this.musicGain);source.start();this.startedAt=this.ctx.currentTime;this.source=source;this.starts++;
    }catch(error){this.error=error.message;if(this.settings.music)this.onError();}
    finally{this.loading=false;}
  }
  setPaused(paused){this.paused=paused;if(this.unlocked)this.sync();}
  stopVoices(){
    this.voiceRequests.clear();
    for(const source of this.voices.values())source.stop();
    this.voices.clear();
  }
  async playVoice(kind){
    const request=Symbol(kind);
    this.voiceRequests.set(kind,request);
    try{
      const ctx=this.context();
      if(!this.voiceBuffers.has(kind)){
        this.voiceBuffers.set(kind,this.voiceBytes.get(kind).then(bytes=>bytes?ctx.decodeAudioData(bytes):null));
      }
      const buffer=await this.voiceBuffers.get(kind);
      if(!buffer||request!==this.voiceRequests.get(kind)||!this.settings.sound||this.paused)return;
      this.voices.get(kind)?.stop();
      const source=ctx.createBufferSource(),gain=ctx.createGain();
      source.buffer=buffer;gain.gain.value=kind==='meow'?.52:.62;
      source.connect(gain);gain.connect(ctx.destination);
      source.onended=()=>{
        source.disconnect();gain.disconnect();
        if(this.voices.get(kind)===source)this.voices.delete(kind);
      };
      source.start();this.voices.set(kind,source);this.voiceCounts[kind]++;this.effects++;
    }catch{}
  }
  playEffect(kind){
    if(!this.settings.sound||this.paused||!this.unlocked)return;
    if(Object.hasOwn(VOICE_URLS,kind)){this.playVoice(kind);return;}
    try{
      const ctx=this.context(),t=ctx.currentTime,osc=ctx.createOscillator(),gain=ctx.createGain();osc.type='sine';
      const initial=kind==='invalid'?210:kind==='finish'?440:kind==='select'?520:360;
      osc.frequency.setValueAtTime(initial,t);osc.frequency.exponentialRampToValueAtTime(kind==='invalid'?150:initial*1.35,t+.09);
      gain.gain.setValueAtTime(.0001,t);gain.gain.exponentialRampToValueAtTime(.055,t+.015);gain.gain.exponentialRampToValueAtTime(.0001,t+.16);
      osc.connect(gain);gain.connect(ctx.destination);osc.start(t);osc.stop(t+.18);this.effects++;
      osc.onended=()=>{osc.disconnect();gain.disconnect();};
    }catch{}
  }
  status(){
    let rms=0;
    if(this.analyser&&this.ctx.state==='running'){
      const samples=new Float32Array(this.analyser.fftSize);this.analyser.getFloatTimeDomainData(samples);
      rms=Math.sqrt(samples.reduce((sum,value)=>sum+value*value,0)/samples.length);
    }
    return{unlocked:this.unlocked,contextState:this.ctx?.state??'locked',paused:this.paused,musicEnabled:this.settings.music,
      effectsEnabled:this.settings.sound,volume:this.settings.musicVolume,gain:this.musicGain?.gain.value??0,loaded:Boolean(this.buffer),sourceStarts:this.starts,
      playing:Boolean(this.source)&&this.ctx?.state==='running'&&!this.paused&&this.settings.music&&this.settings.musicVolume>0,
      musicRms:rms,loopSeconds:this.buffer?.duration??0,elapsed:this.source?this.ctx.currentTime-this.startedAt:0,effectCount:this.effects,voiceCounts:{...this.voiceCounts},voicePlaying:this.voices.size>0,error:this.error};
  }
}
