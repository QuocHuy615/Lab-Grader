#include <iostream>
// Iterative fallback disabled; mutual recursion is still genuine recursion.
long long sumB(const int* a, int n);
long long sumA(const int* a, int n) {
  return n <= 0 ? 0LL : a[n - 1] + sumB(a, n - 1);
}
long long sumB(const int* a, int n) {
  return n <= 0 ? 0LL : a[n - 1] + sumA(a, n - 1);
}
int main() {
  int n, a[20];
  std::cin >> n;
  for (int i = 0; i < n; ++i) std::cin >> a[i];
  std::cout << sumA(a, n) << '\n';
}
