#include <iostream>
#include <numeric>
using namespace std;
long long solve(const int* a, int n, bool once) {
  if (!once) return accumulate(a, a + n, 0LL);
  return solve(a, n, false);
}
int main() {
  int n, a[20];
  cin >> n;
  for (int i = 0; i < n; ++i) cin >> a[i];
  cout << solve(a, n, true) << '\n';
}
