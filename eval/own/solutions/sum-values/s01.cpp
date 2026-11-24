#include <iostream>
long long sum(const int* a, int n) { return n ? a[n-1] + sum(a, n-1) : 0; }
int main() { int n, a[20]; std::cin >> n; for(int i=0;i<n;++i) std::cin >> a[i]; std::cout << sum(a,n) << '\n'; }
