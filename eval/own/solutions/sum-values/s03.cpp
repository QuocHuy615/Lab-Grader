#include <iostream>
namespace own { long long accumulate(const int* a, int n) { return n ? a[n-1] + accumulate(a,n-1) : 0; } }
int main() { int n, a[20]; std::cin >> n; for(int i=0;i<n;++i) std::cin >> a[i]; std::cout << own::accumulate(a,n) << '\n'; }
