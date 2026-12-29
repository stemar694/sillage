// SPDX-License-Identifier: GPL-3.0-only
/* FM-1 RAM loader. All LCD transfers finish before returning to flash code. */
static unsigned shown;
static void block(unsigned x,unsigned y,unsigned w,unsigned h,uint16_t color)
{
    if (fm1_lcd_timeouts) return;
    lcd_fill(x,y,w,h,color);
    lcd_sync();
}

#include "art.h"
static void loading(unsigned percent)
{
    if (fm1_lcd_timeouts || percent==shown) return;
    if (shown==100) {
        block(20,85,200,40,0);
        block(20,171,200,15,0);
        caption(171,"UPDATING",3,0xffff);
    }
    if (percent<shown) block(20,139,200,12,0x2146);
    if (shown==100 || shown/5!=percent/5) bottle(120,51,2,percent,0x67ba,2);
    shown=percent;
    if (percent) block(20,139,percent*2,12,0x67ba);
    block(56,85,128,40,0);
    char digits[]={(char)('0'+percent/10),(char)('0'+percent%10),'%',0};
    caption(85,digits+(percent<10),8,0xffff);
}

static void loading_start(void)
{
    lcd_init();
    if (fm1_lcd_timeouts) return;
    bottle(120,51,2,0,0x67ba,2);
    caption(60,"SILLAGE",3,0xfcc6);
    caption(207,"KEEP USB CONNECTED",3,0x67ba);
    shown=100;
    loading(0);
}

static void loading_result(int rc)
{
    if (fm1_lcd_timeouts) return;
    block(20,85,200,66,0);
    block(20,171,200,15,0);
    caption(97,rc?"ERROR":"RESTART",5,rc?0xf9e7:0x67ba);
    caption(171,rc?"CHECK INSTALLER":"UPDATE OK",3,0xffff);
    shown=100;
}
