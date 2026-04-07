# Programming Concepts

Key programming concepts and C++ notes.
Related: [[Network Security Notes]] | [[Markdown Cheatsheet]]

#programming #cpp #reference

---

## C++ Core Concepts

### Pointers vs References

```cpp
int value = 42;

// Pointer — holds memory address, can be null, reassignable
int* ptr = &value;
std::cout << *ptr;  // dereference → 42

// Reference — alias for a variable, cannot be null, cannot reassign
int& ref = value;
ref = 100;  // value is now 100
```

### Smart Pointers (C++11+)

```cpp
#include <memory>

// unique_ptr — single owner, auto-freed
std::unique_ptr<int> up = std::make_unique<int>(42);

// shared_ptr — reference counted
std::shared_ptr<int> sp = std::make_shared<int>(42);

// weak_ptr — non-owning observer
std::weak_ptr<int> wp = sp;
```

### Move Semantics

```cpp
std::vector<int> source = {1, 2, 3, 4, 5};

// Copy (expensive for large objects)
std::vector<int> copy = source;

// Move (transfers ownership, source becomes empty)
std::vector<int> moved = std::move(source);
```

---

## Data Structures

| Structure | Access | Insert | Delete | Use case |
|-----------|--------|--------|--------|----------|
| Array/vector | O(1) | O(n) | O(n) | Random access |
| Linked list | O(n) | O(1) | O(1) | Frequent insert/delete |
| Hash map | O(1) avg | O(1) avg | O(1) avg | Key-value lookup |
| Binary tree | O(log n) | O(log n) | O(log n) | Sorted data |
| Stack | O(1) top | O(1) | O(1) | LIFO |
| Queue | O(1) front | O(1) | O(1) | FIFO |

---

## Shell Scripting Patterns

### Argument parsing

```bash
#!/bin/bash
while [[ "$#" -gt 0 ]]; do
    case $1 in
        -h|--help) echo "Usage: $0 [-v] [-o output]"; exit 0 ;;
        -v|--verbose) VERBOSE=1 ;;
        -o|--output) OUTPUT="$2"; shift ;;
        *) echo "Unknown: $1"; exit 1 ;;
    esac
    shift
done
```

### Error handling

```bash
set -euo pipefail  # exit on error, undefined var, pipe failure

function cleanup() {
    echo "Cleaning up..."
    rm -f /tmp/mytemp.*
}
trap cleanup EXIT  # always runs on exit

# Safe file operations
if [[ -f "$FILE" ]]; then
    cp "$FILE" "${FILE}.bak"
fi
```

### Logging

```bash
LOG_FILE="/var/log/myscript.log"

log() {
    echo "[$(date '+%Y-%m-%d %H:%M:%S')] $*" | tee -a "$LOG_FILE"
}

log "INFO: Script started"
log "ERROR: Something went wrong"
```

---

## Algorithms: Big-O Quick Reference

```
O(1)       → Constant   — hash lookup, array index
O(log n)   → Logarithmic — binary search
O(n)       → Linear     — linear search
O(n log n) → Quasilinear — merge sort, heapsort
O(n²)      → Quadratic  — bubble sort, nested loops
O(2ⁿ)      → Exponential — brute-force
```

---

## Security-Relevant C++ Patterns

```cpp
// Avoid buffer overflow — use std::string, not char arrays
std::string input;
std::getline(std::cin, input);  // safe
// NOT: gets(buf);  // NEVER use gets()

// Use bounds-checked access
std::vector<int> v = {1, 2, 3};
v.at(5);  // throws std::out_of_range (safe)
v[5];     // undefined behavior (unsafe)

// Sanitize user input
bool is_safe_filename(const std::string& name) {
    return name.find("..") == std::string::npos &&
           name.find("/") == std::string::npos;
}
```

---

*Related: [[Network Security Notes]] — security tools and concepts*
