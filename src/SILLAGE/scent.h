// SPDX-License-Identifier: GPL-3.0-only
#ifndef SCENT_H
#define SCENT_H
#include <stdint.h>
enum { RATE=44100, SCENTS=32 };
typedef struct { const char *name; uint8_t ratio, shine, dust, sustain; uint16_t color; } Recipe;
extern Recipe shelf[SCENTS];
typedef struct {
    uint8_t scent,air,wood,motion,trail,strength,rise,release,speed,echo;
} Patch;
typedef struct {Patch patch; int key,velocity,pressure,external,breath,serial;} Gesture;
typedef struct {volatile unsigned level,stage;} Meter;
extern Meter meter;
void prepare(void);
void sample(int32_t *out,unsigned frames,Gesture g);
#endif
