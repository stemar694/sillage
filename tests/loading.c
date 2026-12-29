#include <stdint.h>
#include <assert.h>
static int fm1_lcd_timeouts;
static unsigned draws;
static void lcd_init(void){}
static void lcd_sync(void){}
static void lcd_fill(unsigned x,unsigned y,unsigned w,unsigned h,uint16_t c){
    assert(x+w<=240 && y+h<=240); draws++;
}
#include "../src/loader/loading.h"
int main(void){
    loading_start();
    for(unsigned i=0;i<100;i++)loading(i);
    loading_result(0);
    loading(0);
    loading_result(-1);
    assert(draws>1000);
    unsigned old=draws;
    fm1_lcd_timeouts=1;
    loading(40); loading_result(0);
    assert(draws==old);
}
