// SPDX-License-Identifier: GPL-3.0-only
/* Browser bindings for the same instrument module used by the FM-1. */
#include "../src/SILLAGE/module.c"
void *memset(void *d,int c,size_t n){
    uint8_t *p=d;
    while(n--)*p++=c;
    return d;
}
void *memcpy(void *d,const void *s,size_t n){
    uint8_t *p=d;
    const uint8_t *q=s;
    while(n--)*p++=*q++;
    return d;
}
static uint32_t clock_ms;
static uint32_t ms(void){return clock_ms;}
static void blit(int32_t x,int32_t y,int32_t w,int32_t h,const uint16_t *d){}
static const hb_host_t browser={.ms=ms,.blit=blit};
#define API(name) __attribute__((export_name(#name)))
API(start) void start(void){init(&browser);}
API(picture) uint16_t *picture(uint32_t time,int level,int stage){
    clock_ms=time;
    meter.level=level;meter.stage=stage;
    draw(1);
    return screen;
}
API(change) void change(int id,int value){
    if(id==10){bank.bpm=limit(value,40,200);return;}
    if(id<0 || id>=10)return;
    ((uint8_t*)&g.patch)[id]=limit(value,0,id?100:31);
    publish();
}
API(key) void key(int pitch,int strength){note(0,pitch,strength);}
API(air) void air(int value){
    if(value<0)release();
    else cc(0,2,value);
}
API(button) void button(int id){ui(HB_EV_BTN_DOWN|id,0);}
API(status) int status(void){return rec | (playing<<1) | (bank.n<<2);}
API(gesture) Gesture *gesture(void){return &g;}
API(bytes) int bytes(void){return sizeof g;}
API(title) const char *title(unsigned id){return shelf[id%32].name;}
API(readValue) int readValue(int id){return id==10?bank.bpm:((uint8_t*)&g.patch)[id];}
static int32_t pcm[2*256];
API(sound) int32_t *sound(unsigned n){
    if(n>256)return 0;
    memset(pcm,0,2*n*sizeof *pcm);
    sample(pcm,n,g);
    return pcm;
}
API(meters) unsigned meters(void){return (meter.stage<<16)|meter.level;}
static __typeof__(bank) saved;
API(store) uint8_t *store(void){saved=bank;saved.patch=g.patch;return (uint8_t*)&saved;}
API(bankBytes) int bankBytes(void){return sizeof bank;}
API(recall) void recall(void){
    if(saved.n>8 || saved.bpm<40 || saved.bpm>200 || saved.patch.scent>=SCENTS)return;
    for(unsigned i=0;i<sizeof(Patch);i++)if(((uint8_t*)&saved.patch)[i]>100)return;
    for(int i=0;i<8;i++)if(saved.steps[i].scent>=SCENTS || saved.steps[i].key>127 || saved.steps[i].velocity>127)return;
    bank=saved;g.patch=bank.patch;
    publish();
}
