#include <unistd.h>
int main() { char bytes[4096] = {}; for (;;) { write(1, bytes, sizeof bytes); write(2, bytes, sizeof bytes); } }
