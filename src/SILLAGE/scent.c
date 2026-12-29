// SPDX-License-Identifier: GPL-3.0-only
#include "scent.h"
#include <math.h>
#include <string.h>
/* Heart partial in sixteenths, top sparkle, air texture, base persistence, glass. */
Recipe shelf[SCENTS]={
 {"NILE GARDEN",24,45,36,3,0x9f16},{"CHLOE ROSE",48,88,7,5,0xfcfa},
 {"FIREPLACE",8,15,96,7,0xfac4},{"LIBRE",32,70,21,4,0xfe26},
 {"ALIEN",45,66,8,7,0xb33e},{"GOOD GIRL",20,53,24,5,0x649e},
 {"GARDENIA",40,62,20,3,0xfe1c},{"LA VIE EST BELLE",56,79,8,6,0xfbd6},
 {"LE MALE",12,32,28,5,0x67fb},{"BOSS BOTTLED",27,35,38,4,0xc673},
 {"SAUVAGE",19,49,60,6,0x5d1f},{"NEROLI",64,98,25,2,0xff85},
 {"TEA MIST",23,22,82,2,0x8fd8},{"SMOKED FIG",9,44,74,7,0xd358},
 {"IRIS INK",34,71,22,5,0xb53f},{"SEA SALT",54,78,88,2,0x9fff},
 {"AMBER RESIN",16,29,14,8,0xfca4},{"MUSK",17,18,42,7,0xff18},
 {"CEDAR RAIN",11,46,89,6,0x5ed3},{"PEAR DEW",72,93,15,2,0xcfea},
 {"VETIVER",14,21,53,6,0x9588},{"SUEDE",10,17,68,4,0xeccf},
 {"GRAPEFRUIT",80,95,61,1,0xfd28},{"VANILLA SKY",25,43,9,8,0xff73},
 {"SAFFRON",41,78,43,3,0xfb07},{"OUD NOIR",7,20,37,8,0xb3b6},
 {"LILAC",50,84,17,6,0xd55f},{"PINE",29,42,62,4,0x5f4b},
 {"BLACK TEA",15,23,76,5,0xe453},{"LOTUS",36,69,32,7,0xbff9},
 {"COCOA",13,26,12,6,0xcc6c},{"MOON PEPPER",63,99,99,4,0xfafe}
};
Meter meter;
static int16_t wave[2048],delay[8192];
static uint32_t step[128];
static struct {
    uint32_t a,b,c,lfo,seed,pos;
    int env,cloud,charge,prev,serial,noise,edge;
} v;
void prepare(void){
    memset(&v,0,sizeof v);v.seed=0x516a;
    memset(delay,0,sizeof delay);
    for(int i=0;i<2048;i++)wave[i]=(int16_t)(16383.f*sinf(i*.00306796158f));
    for(int i=0;i<128;i++)step[i]=(uint32_t)(440.f*powf(2.f,(i-69)/12.f)*(4294967296.f/RATE));
}
/* Fixed point oscillator bank with an evolving FM index and stereo diffusion. */
__attribute__((noinline,section(".ram_text.scent")))
void sample(int32_t *out,unsigned n,Gesture g){
    Patch p=g.patch;
    const Recipe *r=shelf+p.scent;
    int key=g.key, gate=g.external?g.breath:g.velocity;
    int attack=10+p.rise/25;
    int tail=12+(r->sustain+p.release/10)/4;
    int color=r->shine+100-p.wood;
    uint32_t base=step[key], partial=(base>>4)*r->ratio;
    while(partial>1900000000u)partial>>=1;
    if(gate && (!v.prev || v.serial!=g.serial)){
        v.charge=0;v.edge=32767;
    }
    if(!gate && v.prev && !g.external){
        v.cloud=(v.charge>>1)+(v.prev<<20);
        v.edge=32767;
    }
    v.serial=g.serial;v.prev=gate;
    if(g.external)v.cloud=0;
    int target=gate*(p.air+20)*30000;
    if(!g.external)target=(target>>2)+(g.pressure<<18);
    for(unsigned i=0;i<n;i++){
        v.charge+=(((gate<<22)-v.charge)>>(gate?attack:10));
        v.env+=(target-v.env)>>(gate?(g.external?9:attack):10);
        v.cloud-=(v.cloud+((1<<tail)-1))>>tail;
        v.edge-=(v.edge+4095)>>12;
        v.seed=v.seed*1664525u+1013904223u;
        int noise=(int)(v.seed>>16)-32768;
        v.noise+=(noise-v.noise)>>3;
        v.lfo+=45000+p.speed*6400;
        int wind=wave[v.lfo>>21]*p.motion>>14;
        v.a+=base+(base>>15)*wind;
        v.b+=partial;
        v.c+=base+(base>>12)*(1+p.motion/8);
        int heart=wave[v.b>>21];
        int index=(color*(p.strength+20)>>6)+(v.edge>>7);
        uint32_t phase=v.a+(uint32_t)(heart*index)*128u;
        int tone=wave[phase>>21]+(wave[v.c>>21]>>1);
        tone+=(heart*color)>>8;
        tone+=((noise-v.noise)*r->dust*(32+(v.edge>>8)))>>16;
        int amp=(v.env>>15)+(v.cloud>>15);
        int dry=(tone*amp)>>15;
        int l=delay[(v.pos+1531)&8191],right=delay[(v.pos+3567)&8191];
        int feed=dry+((l+right)*(50+p.echo)>>9);
        delay[v.pos]=feed>30000?30000:feed< -30000?-30000:feed;
        v.pos=(v.pos+1)&8191;
        *out+++=dry+((l*p.trail)>>7);
        *out+++=dry+((right*p.trail)>>7);
    }
    meter.level=(v.env+v.cloud)>>21;
    meter.stage=gate?(g.external?3:1):v.cloud>1000000?2:0;
}
