#include <stdio.h>
#include "../src/SILLAGE/scent.h"
static void block(unsigned x,unsigned y,unsigned w,unsigned h,uint16_t c){
    printf("<rect x='%u' y='%u' width='%u' height='%u' fill='#%02x%02x%02x'/>",x,y,w,h,
        (c>>11)*255/31,((c>>5)&63)*255/63,(c&31)*255/31);
}
#include "../src/SILLAGE/art.h"
int main(void){
    int ids[]={0,1,2,14};
    for(int v=0;v<4;v++){
        prepare();
        bottle(6+v*12,18,1,78,shelf[ids[v]].color,v);
        Gesture g={.patch={ids[v],85,50,35,55,50,35,55,34,60},.key=60,.velocity=110,.serial=1};
        char name[]="build/0.raw"; name[6]+=v;
        FILE *f=fopen(name,"wb");
        if(!f)return 1;
        for(int i=0;i<700;i++){
            int32_t buf[256]={0};
            if(i==235)g.velocity=0;
            sample(buf,128,g);
            for(int j=0;j<256;j+=2){
                int16_t y=(buf[j]+buf[j+1])/2;
                if(i>650)y=y*(699-i)/49;
                fwrite(&y,2,1,f);
            }
        }
        fclose(f);
    }
}
