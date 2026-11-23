#include <unistd.h>
int main() { if (!fork()) { setsid(); sleep(300); } sleep(300); }
