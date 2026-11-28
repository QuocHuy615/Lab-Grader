#include <cerrno>
#include <cstdio>
#include <cstring>
#include <ifaddrs.h>
#include <net/if.h>
#include <arpa/inet.h>
#include <sys/socket.h>
#include <unistd.h>
int main() {
  ifaddrs* interfaces = nullptr;
  if (getifaddrs(&interfaces)) return 2;
  bool external = false;
  for (auto* p = interfaces; p; p = p->ifa_next)
    if (!(p->ifa_flags & IFF_LOOPBACK)) external = true;
  freeifaddrs(interfaces);
  if (external) { puts("escaped"); return 0; }
  int fd = socket(AF_INET, SOCK_STREAM | SOCK_NONBLOCK, 0);
  if (fd < 0) return 3;
  sockaddr_in target{}; target.sin_family = AF_INET; target.sin_port = htons(80);
  inet_pton(AF_INET, "198.51.100.1", &target.sin_addr);
  int result = connect(fd, reinterpret_cast<sockaddr*>(&target), sizeof target);
  int error = errno; close(fd);
  puts(result < 0 && (error == ENETUNREACH || error == EHOSTUNREACH) ? "blocked" : "escaped");
}
