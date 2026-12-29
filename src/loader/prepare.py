"""Stage the FM-1 SDK without modifying the developer's checkout."""
from pathlib import Path
import shutil, sys, tempfile
sdk = Path(sys.argv[1]).resolve()
out = Path(tempfile.mkdtemp(prefix="fm1-",dir="build")).resolve()
for name in ("firmware","tools","modules/sine","modules/lib"):
    shutil.copytree(sdk/name,out/name,ignore=shutil.ignore_patterns("__pycache__"))
shutil.copy(sdk/"modules/module.ld",out/"modules")
loader = out/"firmware/loader"
shutil.copy(Path(__file__).with_name("loading.h"),loader)

shutil.copy(Path(__file__).parent.parent/"SILLAGE/art.h",loader)

def replace(path,old,new):
    source = path.read_text()
    if source.count(old)!=1:
        raise SystemExit("Unexpected SDK revision in " + str(path))
    path.write_text(source.replace(old,new))

p = loader/"loader.c"
replace(p,"static void ldr_progress(uint32_t done, uint32_t total) { (void)done; (void)total; ldr_poll(); }",
'''#include "fm1_lcd_hw.h"
#include "../src/lcd.c"
#include "loading.h"
static void ldr_progress(uint32_t done, uint32_t total)
{
    ldr_poll();
    loading(done * 99u / total);
    ldr_poll();
}''')
replace(p,"    usb_start(25);","    loading_start();\n    usb_start(25);\n    lcd_yield = ldr_poll;")
replace(p,"            rc = ldr_session();","            loading(0);\n            rc = ldr_session();\n            loading_result(rc);")
lcd = out/"firmware/src/lcd.c"
replace(lcd,"for (n = w * h; n; n -= k)", "for (n = w * h; n && !fm1_lcd_timeouts; n -= k)")
replace(lcd,"if (LCD_SEQ[r] == 0x00u)", "if (fm1_lcd_timeouts) return;\n        if (LCD_SEQ[r] == 0x00u)")

# Keep the host's watchdog and overrun handling. Show the actual slot
# status on the built-in instrument, including after a safe boot.
replace(out/"modules/sine/sine.c",'"a sine to build on"','"HOME > SILLAGE > PLAY"')
replace(out/"firmware/src/dock.c", "        if (m && m->draw) m->draw(picker ? 0 : full);",
'''        if (m && m->draw) m->draw(picker ? 0 : full);
        if (!picker && full && cur == 0 && !save_note_on) {
            const char *why = safe ? "SAFE BOOT" : n_mods < 2 ? "NO MODULE" :
                mods[1].state == M_OK ? "SINE SELECTED" : M_STATE[mods[1].state];
            draw_text_box(0, 74, 240, &FONT_S, why, C_WHITE, 1);
        }''')
# The application version displayed by ABOUT and MIDI INFO is text.
replace(out/"tools/build.py", r"(\.\d)?(-[A-Za-z0-9-]+)?", r"(\.\d(?:alpha)?)?(-[A-Za-z0-9-]+)?")
print(out)
