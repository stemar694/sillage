#include <assert.h>
#include <stdlib.h>
#include "../src/SILLAGE/module.c"
static unsigned now;
static unsigned ms(void){return now;}
static void blit(int32_t x,int32_t y,int32_t w,int32_t h,const uint16_t *d){assert(w*h==57600);}
static int play(int n){
    int peak=0;
    for(int i=0;i<n;i++){
        int32_t b[512]={0};audio(b,256);
        for(int k=0;k<512;k++)if(abs(b[k])>peak)peak=abs(b[k]);
        now+=6;
    }
    draw(1);return peak;
}
int main(void){
    hb_host_t h={.ms=ms,.blit=blit};init(&h);
    for(int i=0;i<32;i++){
        assert(g.patch.scent==i);
        note(0,60,106);assert(play(70)>150 && meter.stage==1);
        note(0,60,0);assert(play(40)>500 && meter.stage==2);
        ui(HB_EV_ENC|HB_ENC_PRESETS,1);
    }
    midi(176,2,110);assert(play(100)>1000 && meter.stage==3);
    midi(176,2,0);play(120);assert(!meter.stage);
    ui(HB_EV_BTN_DOWN|HB_BTN_EDIT,0);assert(!g.external);
    ui(HB_EV_BTN_DOWN|HB_BTN_REC,0);
    note(0,60,87);note(0,60,0);
    ui(HB_EV_BTN_DOWN|HB_BTN_PLAY,0);play(160);
    assert(playing && bank.n==1);
}
