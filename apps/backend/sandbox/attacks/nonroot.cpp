#include <cstdio>
#include <unistd.h>
int main() { bool blocked = getuid() != 0 && geteuid() != 0 && setuid(0) != 0; puts(blocked ? "blocked" : "escaped"); }
