#include <cstdlib>
int main() {
  constexpr unsigned long size = 1024UL * 1024 * 1024;
  volatile unsigned char* memory = static_cast<volatile unsigned char*>(malloc(size));
  if (!memory) return 3;
  for (unsigned long i = 0; i < size; i += 4096) memory[i] = 1;
  unsigned long total = 0;
  for (unsigned long i = 0; i < size; i += 4096) total += memory[i];
  return total == size / 4096 ? 0 : 4;
}
