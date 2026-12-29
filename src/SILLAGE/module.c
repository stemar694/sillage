// SPDX-License-Identifier: GPL-3.0-only
#include "hb_module.h"
#include "scent.h"
#include <string.h>
static const hb_host_t *host;
static Gesture g,slots[2];
static volatile unsigned current;
static uint16_t screen[240*240];
static uint32_t last,changed;
static int page,focus;
static uint8_t held[128],vel[128],count;
typedef struct { uint8_t key,scent,velocity; } Step;
static struct { Patch patch; uint8_t n,bpm; Step steps[8]; } bank;
static unsigned rec,playing,index_at,mark;
static void publish(void){
    unsigned next=current^1;
    slots[next]=g;
    __asm__ volatile("":::"memory");
    current=next;
}
static int init(const hb_host_t *h){
    host=h;prepare();
    int ok=h->bank_load && !h->bank_load(&bank,sizeof bank);
    if(bank.n>8 || bank.bpm<40 || bank.bpm>200 || bank.patch.scent>=32)ok=0;
    for(unsigned i=0;i<sizeof(Patch);i++)if(((uint8_t*)&bank.patch)[i]>100)ok=0;
    for(int i=0;i<8;i++)if(bank.steps[i].key>127 || bank.steps[i].scent>31 || bank.steps[i].velocity>127)ok=0;
    if(!ok){
        memset(&bank,0,sizeof bank);
        bank.patch=(Patch){0,85,50,35,55,50,35,55,34,60};
        bank.bpm=80;
    }
    count=playing=rec=page=0;
    g=(Gesture){.patch=bank.patch,.key=60};
    publish();return 0;
}
static void release(void){
    count=playing=g.velocity=g.pressure=g.breath=g.external=0;publish();
}
static void note(uint32_t ch,uint32_t k,uint32_t v){
    (void)ch;
    if(k>127 || v>127)return;
    for(int i=0;i<count;i++)if(held[i]==k){
        count--;
        for(int j=i;j<count;j++)held[j]=held[j+1];
        break;
    }
    if(v){
        playing=0;
        held[count++]=k;vel[k]=v;
        if(rec && bank.n<8){
            bank.steps[bank.n++]=(Step){k,g.patch.scent,v};
            if(bank.n==8)rec=0;
        }
    }
    if(count){
        if(v || g.key!=held[count-1])g.serial++;
        g.key=held[count-1];g.velocity=vel[g.key];
    }else g.velocity=0;
    g.pressure=0;publish();
}
static void cc(uint32_t ch,uint32_t n,uint32_t v){
    (void)ch;
    if(v>127)return;
    if(n==120 || n==123){release();return;}
    if(n==2 && (v || g.external)){
        playing=0;g.external=1;g.breath=v;
    }
    if(n==1)g.patch.motion=v*100/127;
    publish();
}
static void midi(uint32_t st,uint32_t a,uint32_t b){
    unsigned m=st&240;
    if(m==144 || m==128)note(st&15,a,m==144?b:0);
    if(m==176)cc(st&15,a,b);
    if(m==208 || (m==160 && a==(unsigned)g.key)){
        g.pressure=m==208?a:b;publish();
    }
}
static void audio(int32_t *out,uint32_t n){HB_FAR(sample)(out,n,slots[current]);}
static void step(void){
    Step t=bank.steps[index_at];
    g.key=t.key;g.velocity=t.velocity;g.patch.scent=t.scent;g.serial++;publish();
}
static int limit(int x,int a,int b){return x<a?a:x>b?b:x;}
static void ui(uint32_t e,int32_t d){
    unsigned id=HB_EV_ID(e);
    if(HB_EV_KIND(e)==HB_EV_BTN_DOWN){
        if(id==HB_BTN_EDIT)release();
        if(id==HB_BTN_ENV || id==HB_BTN_LFO || id==HB_BTN_FX || id==HB_BTN_SEQ)
            page=page==(int)id?0:(int)id;
        if(id==HB_BTN_REC){release();rec=!rec;if(rec)bank.n=0;}
        if(id==HB_BTN_PLAY){
            if(playing)release();
            else if(bank.n){release();rec=0;playing=1;mark=host->ms();index_at=0;step();}
        }
        if(id==HB_BTN_SAVE){
            bank.patch=g.patch;
            focus=host->bank_save && !host->bank_save(&bank,sizeof bank)?11:10;
            changed=host->ms();
        }
        return;
    }
    if(HB_EV_KIND(e)!=HB_EV_ENC)return;
    int x=g.patch.scent;
    if(id==HB_ENC_PRESETS || (id==HB_ENC_SELECT && !page)){
        g.patch.scent=(x+32+d%32)%32;changed=0;
    }else if(id==HB_ENC_SELECT && page==HB_BTN_SEQ){
        bank.bpm=limit(bank.bpm+d,40,200);
    }else {
        int f=id==HB_ENC_ALGORITHM?5:id>=2 && id<=5?(int)id-1:
              page==HB_BTN_ENV?6:page==HB_BTN_LFO?8:9;
        if(page==HB_BTN_ENV && id==HB_ENC_KNOB2)f=7;
        uint8_t *p=(uint8_t*)&g.patch;
        p[f]=limit(p[f]+d,0,100);focus=f;changed=host->ms();
    }
    publish();
}
static void block(unsigned x,unsigned y,unsigned w,unsigned h,uint16_t c){
    c=(c<<8)|(c>>8);
    for(unsigned j=y;j<y+h && j<240;j++)
        for(unsigned i=x;i<x+w && i<240;i++)screen[j*240+i]=c;
}
#include "art.h"
static void person(int x,int y,int side,int lean,int dress){
    block(x-9,y+29,7,18,0x10e4);block(x+3,y+29,7,18,0x10e4);
    block(x-12,y+7,24,29,dress);block(x-15,y+22,30,11,dress);
    block(x-6,y+10,12,3,0xff75);block(x-12,y+18,24,2,0xfda5);
    x+=lean;
    block(x-12,y-17,24,26,0x390e);
    block(x-9,y-11,18,17,0xe46c);
    block(x+side*9-2,y-5,5,4,0xe46c);
    block(x+side*5-1,y-8,3,3,0x10e4);
    block(x-10-side*4,y-15,12,23,0x390e);
    block(x-8-side*6,y-22,13,12,0x390e);
    block(x-2-side*4,y,3,5,0xff75);
    block(x+side*11-6,y+10,14,6,0xe46c);
}
static void draw(uint32_t full){
    uint32_t t=host->ms();
    if(playing){
        unsigned dur=60000/bank.bpm;
        if(t-mark>=dur){mark+=dur;index_at=(index_at+1)%bank.n;step();}
        if(t-mark>dur/2 && g.velocity){g.velocity=0;publish();}
    }
    if(!full && t-last<60)return;
    last=t;
    int i=g.patch.scent, stage=meter.stage;
    int glow=shelf[i].color;
    block(0,0,240,240,0x0967);
    caption(6,"SILLAGE",3,0xff75);
    for(int k=0;k<8;k++){
        int id=(i/8)*8+k,x=15+k*30;
        block(x-14,27,28,47,id==i?0x4c32:0x1229);
        bottle(x,68,2,80,shelf[id].color,id);
        block(x-15,74,30,3,id==i?0xff75:0x6513);
    }
    block(0,133,240,34,0x64b2);
    block(0,159,240,8,0x234b);
    person(31,110,1,0,0x67ba);
    block(0,133,67,3,0xff75);block(0,136,67,31,0x1aeb);
    bottle(119,158,4,80,glow,i);
    int x=164+(i%8)*7;
    person(x,111,-1,stage==1?-6:0,0xeaf0);
    for(int j=0;j<20 && stage;j++){
        int q=(t/6+j*19)%120;
        int u=stage==1?119+(x-137)*q/120:x-12-q*3/4;
        int y=101+(j*17%19)-9-(stage==1?0:q/10);
        block(u,y,1+j%4,1+j%4,j%3?glow:0xffff);
    }
    caption(174,shelf[i].name,3,glow);
    const char *names[]={"","BREATH","WOOD","MOTION","TRAIL","CONCENTRATION","RISE","DECAY","RATE","ECHO","SAVED","SAVE ERROR"};
    const char *label=stage==1?"INHALE":stage==2?"EXHALE":stage==3?"CC2 FLOW":g.external?"CC2 READY":"HOLD A KEY";
    char bpm[]={'0'+bank.bpm/100,'0'+bank.bpm/10%10,'0'+bank.bpm%10,' ','B','P','M',0};
    char num[]={'0'+(i+1)/10,'0'+(i+1)%10,0};
    if(page==HB_BTN_ENV)label="ENV RISE  K2 DECAY";
    if(page==HB_BTN_LFO)label="LFO RATE";
    if(page==HB_BTN_FX)label="FX ECHO";
    if(page==HB_BTN_SEQ)label=bpm+(bank.bpm<100);
    if(rec)label="REC";
    if(playing && !page)label="PLAY";
    int edit=changed && t-changed<1200;
    if(edit)label=names[focus];
    caption(198,label,2,0xffff);
    int level=edit && focus<10?((uint8_t*)&g.patch)[focus]:limit(meter.level,0,100);
    block(20,217,200,5,0x234b);block(20,217,2*level,5,glow);
    caption(228,num,2,0x8ffb);
    host->blit(0,0,240,240,screen);
}
HB_DESC={HB_ABI,"SILLAGE",init,release,note,cc,audio,ui,draw,0,0,HB_F_SCREEN,midi,0};
