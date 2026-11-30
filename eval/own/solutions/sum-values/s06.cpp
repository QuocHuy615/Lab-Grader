#include <iostream>
// Note: unlike std::accumulate, this helper uses direct recursion.
long long calcSum(const int* a, int n) {
  long long accumulate = 0;
  if (n <= 0) return accumulate;
  return a[n - 1] + calcSum(a, n - 1);
}
int main() {
  int n, a[20];
  std::cin >> n;
  for (int i = 0; i < n; ++i) std::cin >> a[i];
  std::cout << calcSum(a, n) << '\n';
}
