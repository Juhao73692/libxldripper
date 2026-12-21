/* Standalone macOS regression test. Run from the source root without a drive.
   cc -Dioctl=mock_ioctl -Isrc tests/speed_restore.c src/upstream/XLDCDDABackend.c \
      -framework IOKit -framework CoreFoundation -o /tmp/speed_restore
   /tmp/speed_restore
*/
#include "upstream/XLDCDDABackend.h"
#include <assert.h>
#include <errno.h>
#include <stdarg.h>
#include <sys/ioctl.h>

static int reads[5], writes[2], nread, nwritten, write_error;

int mock_ioctl(int fd, unsigned long op, ...)
{
    assert(fd == -1);
    va_list args;
    va_start(args, op);
    uint16_t *speed = va_arg(args, uint16_t *);
    va_end(args);
    if (op == DKIOCCDGETSPEED) {
        assert(nread < 5);
        int value = reads[nread++];
        if (value < 0) { errno = -value; return -1; }
        *speed = value;
        return 0;
    }
    assert(op == DKIOCCDSETSPEED && nwritten < 2);
    writes[nwritten++] = *speed;
    if (write_error) { errno = write_error; return -1; }
    return 0;
}

static int restore(int original, int prior_error)
{
    nread = nwritten = 0;
    xld_cdread_t disc = {.fd = -1, .original_speed = original,
                         .speed_control = 1, .speed_errno = prior_error};
    int result = xld_cdda_speed_end(&disc);
    assert(!disc.speed_control);
    int calls = nread + nwritten;
    assert(xld_cdda_speed_end(&disc) == 0 && nread + nwritten == calls);
    return result;
}

int main(void)
{
    const int cases[][2] = {{1764,1760}, {2822,2816}, {2823,2816}, {3528,3520},
                            {4234,4224}, {3000,3000}, {65535,65535}};
    for (unsigned i = 0; i < sizeof(cases)/sizeof(*cases); ++i) {
        reads[0] = reads[1] = 704;
        reads[2] = cases[i][0]; // delayed readback
        assert(restore(cases[i][0], 0) == 0);
        assert(nwritten == 1 && writes[0] == cases[i][1]);
    }
    reads[0] = reads[1] = 1764;
    assert(restore(1764, EIO) == EIO && nwritten == 0);
    reads[1] = 2822; // first sample was stale
    reads[2] = 1764;
    assert(restore(1764, 0) == 0 && nwritten == 1 && writes[0] == 1760);
    reads[0] = reads[1] = reads[2] = reads[3] = 2822;
    assert(restore(1764, 0) == 0 && nwritten == 1 && writes[0] == 1760);
    assert(restore(3528, 0) == 0 && nwritten == 2);
    assert(writes[0] == 3520 && writes[1] == 3528);
    reads[0] = reads[1] = -EIO;
    assert(restore(1764, 0) == 0 && nwritten == 1 && writes[0] == 1760);
    write_error = ENXIO;
    assert(restore(1764, EIO) == ENXIO);
    return 0;
}
