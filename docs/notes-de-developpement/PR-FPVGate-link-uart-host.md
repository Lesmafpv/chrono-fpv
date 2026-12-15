## Link UART host: a second host on the link UART (for a Bluetooth bridge)

Builds on the `bp` / `ant` PR (branch `c5-uart-host-pr` contains both). Used by the unofficial Android app "Chrono FPV" for a cable-free 2-board box: a XIAO ESP32-S3 wired to the C5's link UART links the C5 to the phone over Bluetooth LE, and still sends the HDZero OSD over ESP-NOW.

### What it does
- On the link UART, a line that starts with `~` at the start of a line is a **console line from the bridge**: it is queued (4 lines max) and handled exactly like a USB console line. The FPVGate S3 never sends `~`, and the check is skipped while node mode is active.
- Each `~` line (an empty `~` is a keepalive) keeps the **UART host** alive for 3 s. While it is alive, every host frame (`A5 5A ...`, `T`, `R`, `C`) is **also** written to the link UART, through a writer that never blocks: no room in the UART TX buffer, no frame (counted in `drops` when USB isn't connected).
- USB behaviour is unchanged when no bridge talks. With both hosts, USB gets its frames as before (zero wait on USB while mirroring).

### Changes
- `link.h` / `link.cpp`: `setMirror()`, `uartLine()`, `uartHostActive()`, `kUartHostMs`; `send()` writes to USB and/or the mirror; `pollLine()` serves bridge lines first.
- `node.cpp`: `~` line extraction in `poll()` before the S3 parser; `hostMirror()` (checks `uart_get_tx_buffer_free_size`, off in node mode and during an RH session); `hostlink::setMirror(hostMirror)` in `begin()`.
- `test/test_link.cpp` (+ `test/stubs/esp_timer.h`): 7 scenarios (no output before a `~` line, queued lines in order and capped, framed replies, a full UART drops without blocking, keepalive and timeout). `test/run.sh` passes.

### Timing accuracy
The scan engine, meter, detection and record contents are untouched. Mirroring is a non-blocking copy of frames already built for USB.

### Not done
Not yet tested on hardware (C5-Zero + XIAO ESP32-S3). Built with the pinned pioarduino 55.03.35 / ESP-IDF 5.5.1.
