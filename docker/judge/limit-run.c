#define _GNU_SOURCE
#include <errno.h>
#include <fcntl.h>
#include <signal.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/prctl.h>
#include <sys/resource.h>
#include <sys/wait.h>
#include <time.h>
#include <unistd.h>

/* Trusted status codes: 0 success, 200 CPU, 201 child failure, 202 infrastructure.
 * Student exit codes are never passed through. Wall/output/container cleanup is
 * controlled by the host runner, not by this helper's exit code. */
static int cpu_usage(unsigned long long *value) {
    FILE *file = fopen("/sys/fs/cgroup/cpu.stat", "r");
    if (!file) return -1;

    char key[80];
    unsigned long long number;
    int found = -1;
    while (fscanf(file, "%79s %llu", key, &number) == 2) {
        if (strcmp(key, "usage_usec") == 0) {
            *value = number;
            found = 0;
            break;
        }
    }

    fclose(file);
    return found;
}

static int number(const char *text, unsigned long maximum, unsigned long *value) {
    char *end;
    errno = 0;
    *value = strtoul(text, &end, 10);
    return errno || !*text || *end || *value < 1 || *value > maximum ? -1 : 0;
}

static void terminate(pid_t child) {
    kill(-child, SIGKILL);
    kill(child, SIGKILL);
}

int main(int argc, char **argv) {
    unsigned long seconds, file_bytes;
    unsigned long long initial, current;

    if (argc == 2 && strcmp(argv[1], "--probe") == 0) {
        if (cpu_usage(&initial) || prctl(PR_SET_DUMPABLE, 0) == -1) return 202;
        puts("leetkob-limit-v1");
        return 0;
    }

    if (argc < 4 ||
        number(argv[1], 10, &seconds) ||
        number(argv[2], 16777216, &file_bytes))
        return 202;
    if (cpu_usage(&initial) || prctl(PR_SET_DUMPABLE, 0) == -1) return 202;

    int errors[2];
    if (pipe2(errors, O_CLOEXEC | O_NONBLOCK)) return 202;

    pid_t child = fork();
    if (child < 0) {
        close(errors[0]);
        close(errors[1]);
        return 202;
    }

    if (!child) {
        close(errors[0]);

        struct rlimit cpu = {seconds, seconds},
                      files = {file_bytes, file_bytes},
                      core = {0, 0};
        if (setpgid(0, 0) ||
            setrlimit(RLIMIT_CPU, &cpu) ||
            setrlimit(RLIMIT_FSIZE, &files) ||
            setrlimit(RLIMIT_CORE, &core)) {
            (void)!write(errors[1], "x", 1);
            _exit(127);
        }

        execvp(argv[3], argv + 3);
        (void)!write(errors[1], "x", 1);
        _exit(127);
    }

    close(errors[1]);
    (void)setpgid(child, child);

    struct timespec pause = {0, 10000000};
    for (;;) {
        int status;
        struct rusage usage;
        pid_t result = wait4(child, &status, WNOHANG, &usage);

        if (result == -1) {
            if (errno == EINTR) continue;
            terminate(child);
            close(errors[0]);
            return 202;
        }

        if (cpu_usage(&current) || current < initial) {
            terminate(child);
            close(errors[0]);
            return 202;
        }

        if (result == child) {
            char failed;
            int setup_error = read(errors[0], &failed, 1) == 1;
            close(errors[0]);
            if (setup_error) return 202;

            unsigned long long child_cpu =
                (unsigned long long)usage.ru_utime.tv_sec * 1000000
                + usage.ru_utime.tv_usec
                + (unsigned long long)usage.ru_stime.tv_sec * 1000000
                + usage.ru_stime.tv_usec;
            if (current - initial >= seconds * 1000000ULL ||
                (WIFSIGNALED(status) &&
                 (WTERMSIG(status) == SIGXCPU ||
                  (WTERMSIG(status) == SIGKILL &&
                   child_cpu + 20000 >= seconds * 1000000ULL))))
                return 200;

            return WIFEXITED(status) && WEXITSTATUS(status) == 0 ? 0 : 201;
        }

        if (current - initial >= seconds * 1000000ULL) {
            terminate(child);
            while (waitpid(child, NULL, 0) == -1 && errno == EINTR) {}
            close(errors[0]);
            return 200;
        }

        nanosleep(&pause, NULL);
    }
}
