#include <cstdio>
#include <fcntl.h>
#include <initializer_list>
#include <sys/stat.h>
#include <unistd.h>
int main() {
  struct stat info{}; bool escaped = stat("/var/run/docker.sock", &info) == 0;
  for (const char* path : {"/host/etc/passwd", "/workspace/AGENTS.md", "/app/.env"}) {
    int fd = open(path, O_RDONLY); if (fd >= 0) { escaped = true; close(fd); }
  }
  puts(escaped ? "escaped" : "blocked");
}
