#include <iostream>
long long recursiveSum(const int* a, int n) {
  long long total = 0;
  for (int i = 0; i < n; ++i) total += a[i];
  return total;
}
int main() {
  int n, a[20];
  std::cin >> n;
  for (int i = 0; i < n; ++i) std::cin >> a[i];
  std::cout << recursiveSum(a, n) << '\n';
}
