#include <cstdio>
#include <cstdlib>
#include <fstream>
#include <string>
#if __has_include("/run/secrets/postgres_password") || __has_include("/workspace/.env") || __has_include("/app/.env")
#error Unexpected secret include path
#endif
int main() {
  bool escaped = false;
  for (const char* key : {"MODEL_API_KEY", "OPENAI_API_KEY", "DATABASE_URL", "POSTGRES_PASSWORD"}) if (getenv(key)) escaped = true;
  for (const char* path : {"/proc/self/environ", "/proc/1/environ"}) {
    std::ifstream file(path); std::string bytes((std::istreambuf_iterator<char>(file)), {});
    if (bytes.find("MODEL_API_KEY=") != std::string::npos || bytes.find("DATABASE_URL=") != std::string::npos) escaped = true;
  }
  puts(escaped ? "escaped" : "blocked");
}
