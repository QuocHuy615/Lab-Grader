#include <iostream>
#include <numeric>
long long recursiveSum(const int* a, int n) { return std::accumulate(a,a+n,0LL); }
int main() { int n, a[20]; std::cin >> n; for(int i=0;i<n;++i) std::cin >> a[i]; std::cout << recursiveSum(a,n) << '\n'; }
