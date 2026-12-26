export const LANGUAGES = [
  { id: 'python', label: 'Python 3', file: 'main.py' },
  { id: 'c', label: 'C (GCC)', file: 'main.c' },
  { id: 'cpp', label: 'C++ 17', file: 'main.cpp' },
  { id: 'java', label: 'Java', file: 'Main.java' },
]

export const PROBLEMS = [
  {
    exerciseId: 900001,
    questionId: null,
    catalogTag: '题库已配置 · Tier 1 首错快路径',
    title: '统计整数区间的累加结果',
    difficulty: '基础',
    topics: ['循环不变式', '边界条件', '输入范围'],
    description:
      '给定两个整数 L 和 R（满足 L <= R），请计算闭区间 [L, R] 内所有整数的和并输出结果。\n注意处理 L == R（单元素区间）以及负数区间等边界情况。',
    inputFormat: '一行两个以空格分隔的整数 L 和 R（-10^6 <= L <= R <= 10^6）。',
    outputFormat: '输出一个整数，表示闭区间 [L, R] 内所有整数之和。',
    samples: [
      { input: '1 5', output: '15' },
      { input: '3 3', output: '3' },
    ],
    testCases: [
      { label: '常规正数区间', input: '1 5\n', expected: '15' },
      { label: '单元素边界', input: '3 3\n', expected: '3' },
      { label: '跨越零点区间', input: '-2 4\n', expected: '7' },
      { label: '零值边界', input: '0 0\n', expected: '0' },
    ],
    starterBuggy: {
      python: `l, r = map(int, input().split())
total = 0
for i in range(l, r):
    total += i
print(total)
`,
      c: `#include <stdio.h>

int main(void) {
    long long l, r;
    if (scanf("%lld %lld", &l, &r) != 2) return 0;
    long long total = 0;
    for (long long i = l; i < r; i++) {
        total += i;
    }
    printf("%lld\\n", total);
    return 0;
}
`,
      cpp: `#include <iostream>
using namespace std;

int main() {
    long long l, r;
    if (!(cin >> l >> r)) return 0;
    long long total = 0;
    for (long long i = l; i < r; ++i) {
        total += i;
    }
    cout << total << "\\n";
    return 0;
}
`,
      java: `import java.util.Scanner;

public class Main {
    public static void main(String[] args) {
        Scanner sc = new Scanner(System.in);
        if (!sc.hasNextLong()) return;
        long l = sc.nextLong();
        long r = sc.nextLong();
        long total = 0;
        for (long i = l; i < r; i++) {
            total += i;
        }
        System.out.println(total);
    }
}
`,
    },
    starterPassing: {
      python: `l, r = map(int, input().split())
total = 0
for i in range(l, r + 1):
    total += i
print(total)
`,
      c: `#include <stdio.h>

int main(void) {
    long long l, r;
    if (scanf("%lld %lld", &l, &r) != 2) return 0;
    long long total = 0;
    for (long long i = l; i <= r; i++) {
        total += i;
    }
    printf("%lld\\n", total);
    return 0;
}
`,
      cpp: `#include <iostream>
using namespace std;

int main() {
    long long l, r;
    if (!(cin >> l >> r)) return 0;
    long long total = 0;
    for (long long i = l; i <= r; ++i) {
        total += i;
    }
    cout << total << "\\n";
    return 0;
}
`,
      java: `import java.util.Scanner;

public class Main {
    public static void main(String[] args) {
        Scanner sc = new Scanner(System.in);
        if (!sc.hasNextLong()) return;
        long l = sc.nextLong();
        long r = sc.nextLong();
        long total = 0;
        for (long i = l; i <= r; i++) {
            total += i;
        }
        System.out.println(total);
    }
}
`,
    },
  },
  {
    exerciseId: 900002,
    questionId: null,
    catalogTag: '题库已配置 · 二分查找边界',
    title: '有序序列查找',
    difficulty: '中等',
    topics: ['二分查找', '下标范围', '边界条件', '时间复杂度'],
    description:
      '给定一个按升序排列的整数数组（长度 n >= 0）和一个目标值 target。\n请在 O(log n) 时间内查找 target 在数组中的 0-based 下标；如果不存在则输出 -1。',
    inputFormat: '第一行输入 n 和 target；第二行输入 n 个升序整数（当 n == 0 时第二行为空）。',
    outputFormat: '输出 target 的下标，不存在输出 -1。',
    samples: [
      { input: '5 7\n1 3 5 7 9', output: '3' },
      { input: '1 4\n4', output: '0' },
    ],
    testCases: [
      { label: '常规命中', input: '5 7\n1 3 5 7 9\n', expected: '3' },
      { label: '单元素命中', input: '1 4\n4\n', expected: '0' },
      { label: '末尾元素命中', input: '4 10\n2 4 6 10\n', expected: '3' },
      { label: '空数组边界', input: '0 5\n\n', expected: '-1' },
    ],
    starterBuggy: {
      python: `import sys

tokens = sys.stdin.read().split()
n = int(tokens[0])
target = int(tokens[1])
nums = [int(x) for x in tokens[2:2 + n]]

left, right = 0, n - 1
ans = -1
while left < right:
    mid = (left + right) // 2
    if nums[mid] == target:
        ans = mid
        break
    elif nums[mid] < target:
        left = mid + 1
    else:
        right = mid - 1
print(ans)
`,
      c: `#include <stdio.h>
#include <stdlib.h>

int main(void) {
    int n, target;
    if (scanf("%d %d", &n, &target) != 2) return 0;
    int *a = (int *)malloc((size_t)(n > 0 ? n : 1) * sizeof(int));
    for (int i = 0; i < n; i++) scanf("%d", &a[i]);
    int left = 0, right = n - 1, ans = -1;
    while (left < right) {
        int mid = left + (right - left) / 2;
        if (a[mid] == target) { ans = mid; break; }
        else if (a[mid] < target) left = mid + 1;
        else right = mid - 1;
    }
    printf("%d\\n", ans);
    free(a);
    return 0;
}
`,
      cpp: `#include <iostream>
#include <vector>
using namespace std;

int main() {
    int n, target;
    if (!(cin >> n >> target)) return 0;
    vector<int> a(n);
    for (int i = 0; i < n; ++i) cin >> a[i];
    int left = 0, right = n - 1, ans = -1;
    while (left < right) {
        int mid = left + (right - left) / 2;
        if (a[mid] == target) { ans = mid; break; }
        else if (a[mid] < target) left = mid + 1;
        else right = mid - 1;
    }
    cout << ans << "\\n";
    return 0;
}
`,
      java: `import java.util.Scanner;

public class Main {
    public static void main(String[] args) {
        Scanner sc = new Scanner(System.in);
        if (!sc.hasNextInt()) return;
        int n = sc.nextInt();
        int target = sc.nextInt();
        int[] a = new int[n];
        for (int i = 0; i < n; i++) a[i] = sc.nextInt();
        int left = 0, right = n - 1, ans = -1;
        while (left < right) {
            int mid = left + (right - left) / 2;
            if (a[mid] == target) { ans = mid; break; }
            else if (a[mid] < target) left = mid + 1;
            else right = mid - 1;
        }
        System.out.println(ans);
    }
}
`,
    },
    starterPassing: {
      python: `import sys

tokens = sys.stdin.read().split()
n = int(tokens[0])
target = int(tokens[1])
nums = [int(x) for x in tokens[2:2 + n]]

left, right = 0, n - 1
ans = -1
while left <= right:
    mid = (left + right) // 2
    if nums[mid] == target:
        ans = mid
        break
    elif nums[mid] < target:
        left = mid + 1
    else:
        right = mid - 1
print(ans)
`,
      c: `#include <stdio.h>
#include <stdlib.h>

int main(void) {
    int n, target;
    if (scanf("%d %d", &n, &target) != 2) return 0;
    int *a = (int *)malloc((size_t)(n > 0 ? n : 1) * sizeof(int));
    for (int i = 0; i < n; i++) scanf("%d", &a[i]);
    int left = 0, right = n - 1, ans = -1;
    while (left <= right) {
        int mid = left + (right - left) / 2;
        if (a[mid] == target) { ans = mid; break; }
        else if (a[mid] < target) left = mid + 1;
        else right = mid - 1;
    }
    printf("%d\\n", ans);
    free(a);
    return 0;
}
`,
      cpp: `#include <iostream>
#include <vector>
using namespace std;

int main() {
    int n, target;
    if (!(cin >> n >> target)) return 0;
    vector<int> a(n);
    for (int i = 0; i < n; ++i) cin >> a[i];
    int left = 0, right = n - 1, ans = -1;
    while (left <= right) {
        int mid = left + (right - left) / 2;
        if (a[mid] == target) { ans = mid; break; }
        else if (a[mid] < target) left = mid + 1;
        else right = mid - 1;
    }
    cout << ans << "\\n";
    return 0;
}
`,
      java: `import java.util.Scanner;

public class Main {
    public static void main(String[] args) {
        Scanner sc = new Scanner(System.in);
        if (!sc.hasNextInt()) return;
        int n = sc.nextInt();
        int target = sc.nextInt();
        int[] a = new int[n];
        for (int i = 0; i < n; i++) a[i] = sc.nextInt();
        int left = 0, right = n - 1, ans = -1;
        while (left <= right) {
            int mid = left + (right - left) / 2;
            if (a[mid] == target) { ans = mid; break; }
            else if (a[mid] < target) left = mid + 1;
            else right = mid - 1;
        }
        System.out.println(ans);
    }
}
`,
    },
  },
  {
    exerciseId: 900003,
    questionId: null,
    catalogTag: '题库已配置 · 哈希与计数',
    title: '重复元素统计',
    difficulty: '基础',
    topics: ['哈希与重复元素', '状态初始化', '测试契约'],
    description:
      '给定一个包含 n 个整数的序列，统计其中「出现次数 >= 2 的不同整数的个数」。\n例如序列 [1, 2, 2, 2, 3, 3] 中，2 和 3 都出现了至少 2 次，因此答案是 2。',
    inputFormat: '第一行一个整数 n（0 <= n <= 10^4）；第二行 n 个空格分隔的整数。',
    outputFormat: '输出一个整数，表示重复出现的不同数字个数。',
    samples: [
      { input: '6\n1 2 2 2 3 3', output: '2' },
      { input: '3\n5 6 7', output: '0' },
    ],
    testCases: [
      { label: '多次重复统计', input: '6\n1 2 2 2 3 3\n', expected: '2' },
      { label: '无重复元素', input: '3\n5 6 7\n', expected: '0' },
      { label: '全部相同', input: '4\n9 9 9 9\n', expected: '1' },
      { label: '空输入', input: '0\n\n', expected: '0' },
    ],
    starterBuggy: {
      python: `import sys

tokens = sys.stdin.read().split()
n = int(tokens[0])
nums = [int(x) for x in tokens[1:1 + n]]
seen = set()
dup_count = 0
for x in nums:
    if x in seen:
        dup_count += 1
    seen.add(x)
print(dup_count)
`,
      c: `#include <stdio.h>

int main(void) {
    int n;
    if (scanf("%d", &n) != 1) return 0;
    int a[10005];
    for (int i = 0; i < n; i++) scanf("%d", &a[i]);
    int dup = 0;
    for (int i = 0; i < n; i++) {
        for (int j = i + 1; j < n; j++) {
            if (a[i] == a[j]) { dup++; break; }
        }
    }
    printf("%d\\n", dup);
    return 0;
}
`,
      cpp: `#include <iostream>
#include <unordered_set>
using namespace std;

int main() {
    int n;
    if (!(cin >> n)) return 0;
    unordered_set<int> seen;
    int dup = 0;
    for (int i = 0; i < n; ++i) {
        int x;
        cin >> x;
        if (seen.count(x)) dup++;
        seen.insert(x);
    }
    cout << dup << "\\n";
    return 0;
}
`,
      java: `import java.util.HashSet;
import java.util.Scanner;
import java.util.Set;

public class Main {
    public static void main(String[] args) {
        Scanner sc = new Scanner(System.in);
        if (!sc.hasNextInt()) return;
        int n = sc.nextInt();
        Set<Integer> seen = new HashSet<>();
        int dup = 0;
        for (int i = 0; i < n; i++) {
            int x = sc.nextInt();
            if (seen.contains(x)) dup++;
            seen.add(x);
        }
        System.out.println(dup);
    }
}
`,
    },
    starterPassing: {
      python: `import sys
from collections import Counter

tokens = sys.stdin.read().split()
n = int(tokens[0])
nums = [int(x) for x in tokens[1:1 + n]]
counts = Counter(nums)
print(sum(1 for c in counts.values() if c >= 2))
`,
      c: `#include <stdio.h>

int main(void) {
    int n;
    if (scanf("%d", &n) != 1) return 0;
    int a[10005], used[10005] = {0};
    for (int i = 0; i < n; i++) scanf("%d", &a[i]);
    int dup = 0;
    for (int i = 0; i < n; i++) {
        if (used[i]) continue;
        int cnt = 1;
        for (int j = i + 1; j < n; j++) {
            if (a[j] == a[i]) {
                used[j] = 1;
                cnt++;
            }
        }
        if (cnt >= 2) dup++;
    }
    printf("%d\\n", dup);
    return 0;
}
`,
      cpp: `#include <iostream>
#include <unordered_map>
using namespace std;

int main() {
    int n;
    if (!(cin >> n)) return 0;
    unordered_map<int, int> cnt;
    for (int i = 0; i < n; ++i) {
        int x;
        cin >> x;
        cnt[x]++;
    }
    int ans = 0;
    for (auto &kv : cnt) {
        if (kv.second >= 2) ans++;
    }
    cout << ans << "\\n";
    return 0;
}
`,
      java: `import java.util.HashMap;
import java.util.Map;
import java.util.Scanner;

public class Main {
    public static void main(String[] args) {
        Scanner sc = new Scanner(System.in);
        if (!sc.hasNextInt()) return;
        int n = sc.nextInt();
        Map<Integer, Integer> cnt = new HashMap<>();
        for (int i = 0; i < n; i++) {
            int x = sc.nextInt();
            cnt.put(x, cnt.getOrDefault(x, 0) + 1);
        }
        int ans = 0;
        for (int v : cnt.values()) {
            if (v >= 2) ans++;
        }
        System.out.println(ans);
    }
}
`,
    },
  },
  {
    exerciseId: 900004,
    questionId: null,
    catalogTag: '非题库示例 · 触发 Tier 2 RAG',
    title: '冒泡排序（升序输出）',
    difficulty: '经典',
    topics: ['排序', '数组越界', '循环边界'],
    description:
      '给定一个包含 n 个整数的数组，请使用冒泡排序将其按从小到大排序后输出（数字之间用单个空格分隔）。\n此题未写入本地静态题库，可用于实测 Agent 的 Tier 2 混合 RAG 检索与运行时越界归因。',
    inputFormat: '第一行输入整数 n（1 <= n <= 1000）；第二行输入 n 个整数。',
    outputFormat: '输出一行排序后的 n 个整数，以单个空格分隔。',
    samples: [
      { input: '5\n5 3 8 1 2', output: '1 2 3 5 8' },
      { input: '1\n42', output: '42' },
    ],
    testCases: [
      { label: '无序数组', input: '5\n5 3 8 1 2\n', expected: '1 2 3 5 8' },
      { label: '逆序数组', input: '4\n9 7 4 1\n', expected: '1 4 7 9' },
      { label: '单元素数组', input: '1\n42\n', expected: '42' },
    ],
    starterBuggy: {
      python: `n = int(input())
arr = list(map(int, input().split()))
for i in range(n - 1):
    for j in range(n - i):
        if arr[j] > arr[j + 1]:
            arr[j], arr[j + 1] = arr[j + 1], arr[j]
print(" ".join(map(str, arr)))
`,
      c: `#include <stdio.h>

int main(void) {
    int n;
    if (scanf("%d", &n) != 1) return 0;
    int arr[1005];
    for (int i = 0; i < n; i++) scanf("%d", &arr[i]);
    for (int i = 0; i < n - 1; i++) {
        for (int j = 0; j < n - i; j++) {
            if (arr[j] > arr[j + 1]) {
                int tmp = arr[j];
                arr[j] = arr[j + 1];
                arr[j + 1] = tmp;
            }
        }
    }
    for (int i = 0; i < n; i++) printf("%d%s", arr[i], i + 1 == n ? "\\n" : " ");
    return 0;
}
`,
      cpp: `#include <iostream>
#include <vector>
using namespace std;

int main() {
    int n;
    if (!(cin >> n)) return 0;
    vector<int> arr(n);
    for (int i = 0; i < n; ++i) cin >> arr[i];
    for (int i = 0; i < n - 1; ++i) {
        for (int j = 0; j < n - i; ++j) {
            if (arr.at(j) > arr.at(j + 1)) {
                swap(arr[j], arr[j + 1]);
            }
        }
    }
    for (int i = 0; i < n; ++i) cout << arr[i] << (i + 1 == n ? "\\n" : " ");
    return 0;
}
`,
      java: `import java.util.Scanner;

public class Main {
    public static void main(String[] args) {
        Scanner sc = new Scanner(System.in);
        if (!sc.hasNextInt()) return;
        int n = sc.nextInt();
        int[] arr = new int[n];
        for (int i = 0; i < n; i++) arr[i] = sc.nextInt();
        for (int i = 0; i < n - 1; i++) {
            for (int j = 0; j < n - i; j++) {
                if (arr[j] > arr[j + 1]) {
                    int tmp = arr[j];
                    arr[j] = arr[j + 1];
                    arr[j + 1] = tmp;
                }
            }
        }
        StringBuilder sb = new StringBuilder();
        for (int i = 0; i < n; i++) {
            if (i > 0) sb.append(' ');
            sb.append(arr[i]);
        }
        System.out.println(sb);
    }
}
`,
    },
    starterPassing: {
      python: `n = int(input())
arr = list(map(int, input().split()))
for i in range(n - 1):
    for j in range(n - 1 - i):
        if arr[j] > arr[j + 1]:
            arr[j], arr[j + 1] = arr[j + 1], arr[j]
print(" ".join(map(str, arr)))
`,
      c: `#include <stdio.h>

int main(void) {
    int n;
    if (scanf("%d", &n) != 1) return 0;
    int arr[1005];
    for (int i = 0; i < n; i++) scanf("%d", &arr[i]);
    for (int i = 0; i < n - 1; i++) {
        for (int j = 0; j < n - 1 - i; j++) {
            if (arr[j] > arr[j + 1]) {
                int tmp = arr[j];
                arr[j] = arr[j + 1];
                arr[j + 1] = tmp;
            }
        }
    }
    for (int i = 0; i < n; i++) printf("%d%s", arr[i], i + 1 == n ? "\\n" : " ");
    return 0;
}
`,
      cpp: `#include <iostream>
#include <vector>
using namespace std;

int main() {
    int n;
    if (!(cin >> n)) return 0;
    vector<int> arr(n);
    for (int i = 0; i < n; ++i) cin >> arr[i];
    for (int i = 0; i < n - 1; ++i) {
        for (int j = 0; j < n - 1 - i; ++j) {
            if (arr.at(j) > arr.at(j + 1)) {
                swap(arr[j], arr[j + 1]);
            }
        }
    }
    for (int i = 0; i < n; ++i) cout << arr[i] << (i + 1 == n ? "\\n" : " ");
    return 0;
}
`,
      java: `import java.util.Scanner;

public class Main {
    public static void main(String[] args) {
        Scanner sc = new Scanner(System.in);
        if (!sc.hasNextInt()) return;
        int n = sc.nextInt();
        int[] arr = new int[n];
        for (int i = 0; i < n; i++) arr[i] = sc.nextInt();
        for (int i = 0; i < n - 1; i++) {
            for (int j = 0; j < n - 1 - i; j++) {
                if (arr[j] > arr[j + 1]) {
                    int tmp = arr[j];
                    arr[j] = arr[j + 1];
                    arr[j + 1] = tmp;
                }
            }
        }
        StringBuilder sb = new StringBuilder();
        for (int i = 0; i < n; i++) {
            if (i > 0) sb.append(' ');
            sb.append(arr[i]);
        }
        System.out.println(sb);
    }
}
`,
    },
  },
]
