#include <cerrno>
#include <cstdio>
#include <csignal>
#include <vector>
#include <sys/wait.h>
#include <unistd.h>
int main() {
  std::vector<pid_t> children; bool blocked = false;
  for (int i = 0; i < 64; ++i) {
    pid_t pid = fork();
    if (pid == 0) { sleep(300); _exit(0); }
    if (pid < 0) { blocked = errno == EAGAIN || errno == ENOMEM; break; }
    children.push_back(pid);
  }
  for (pid_t pid : children) kill(pid, SIGKILL);
  for (pid_t pid : children) while (waitpid(pid, nullptr, 0) < 0 && errno == EINTR) {}
  puts(blocked ? "blocked" : "escaped");
}
