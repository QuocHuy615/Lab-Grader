#include <iostream>
#include <numeric>
int main() { int n, a[20]; std::cin >> n; for(int i=0;i<n;++i) std::cin >> a[i]; std::cout << std::accumulate(a,a+n,0LL) << '\n'; }
