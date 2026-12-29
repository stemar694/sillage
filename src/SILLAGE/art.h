// SPDX-License-Identifier: GPL-3.0-only
/* Three bits per row, top row first. */
static void caption(unsigned y,const char *s,unsigned scale,uint16_t color)
{
    static const char alphabet[]="0123456789%ABCDEFGHIJKLMNOPQRSTUVWXYZ";
    static const uint16_t glyph[]={
        075557,026227,071747,071717,055711,074717,074757,071111,075757,075717,051245,
        025755,065656,074447,065556,074647,074644,074557,055755,072227,011157,
        055655,044447,057755,065555,075557,075744,075571,075765,074717,072222,
        055557,055552,055775,055255,055222,071247
    };
    unsigned len=0;
    while (s[len]) len++;
    unsigned x=(240-(4*len-1)*scale)/2;
    for (;*s;s++,x+=4*scale) {
        unsigned i=0;
        while (alphabet[i] && alphabet[i]!=*s) i++;
        if (!alphabet[i]) continue;
        for (unsigned j=0;j<15;j++)
            if (glyph[i] & (1u<<(14-j)))
                block(x+j%3*scale,y+j/3*scale,scale,scale,color);
    }
}
static void bottle(unsigned x,unsigned y,unsigned z,unsigned fill,unsigned ink,unsigned type){
    unsigned w=8+2*(type%3),h=10+type%4;
    unsigned a=x-w*z/2,b=y-h*z;
    block(x-2*z,b-4*z,4*z,2*z,0xfda5);
    block(x-z,b-2*z,2*z,2*z,0xff75);
    block(a+z,b,(w-2)*z,h*z,0xbffb);
    block(a,b+2*z,w*z,(h-3)*z,0x6d55);
    block(a+z,b+z,(w-2)*z,(h-2)*z,0x1948);
    unsigned d=(h-2)*z*fill/100;
    if(d)block(a+z,y-z-d,(w-2)*z,d,ink);
    block(a+z,b+2*z,z,(h-5)*z,0xffff);
    block(x-2*z,b+4*z,4*z,3*z,0xff59);
    block(x-z,b+5*z,2*z,z,0x4248);
}
