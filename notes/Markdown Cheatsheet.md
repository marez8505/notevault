# Markdown Cheatsheet

A complete reference for NoteVault's Markdown support.
See: [[Getting Started]] | [[Welcome to NoteVault]]

#reference #markdown

---

## Headings

```
# Heading 1
## Heading 2
### Heading 3
#### Heading 4
```

---

## Emphasis

```
**bold text**
_italic text_
~~strikethrough~~
**_bold and italic_**
```

**bold** | _italic_ | ~~strikethrough~~

---

## Lists

### Unordered
```
- Item one
- Item two
  - Nested item
```

- Item one
- Item two
  - Nested item

### Ordered
```
1. First
2. Second
3. Third
```

1. First
2. Second
3. Third

### Checkboxes
```
- [ ] Todo item
- [x] Completed item
```

- [ ] Todo item
- [x] Completed item

---

## Links

### Wiki Links (NoteVault special)
```
[[Note Name]]
[[Note Name|Display text]]
```

[[Getting Started]] | [[Welcome to NoteVault|Go home]]

### External Links
```
[Link text](https://example.com)
```

---

## Code

### Inline
```
Use `backticks` for inline code
```

Use `backticks` for inline code

### Block

````
```python
def greet(name):
    return f"Hello, {name}!"
```
````

```python
def greet(name):
    return f"Hello, {name}!"
```

```bash
# Shell example
echo "NoteVault is running"
pip install flask
python app.py
```

```cpp
// C++ example
#include <iostream>
int main() {
    std::cout << "Hello, NoteVault!" << std::endl;
    return 0;
}
```

---

## Blockquotes

```
> This is a blockquote.
> It can span multiple lines.
>
> > Nested blockquote
```

> This is a blockquote.
> It can span multiple lines.

---

## Tables

```
| Column A | Column B | Column C |
|----------|----------|----------|
| Cell 1   | Cell 2   | Cell 3   |
| Cell 4   | Cell 5   | Cell 6   |
```

| Column A | Column B | Column C |
|----------|----------|----------|
| Cell 1   | Cell 2   | Cell 3   |
| Cell 4   | Cell 5   | Cell 6   |

---

## Horizontal Rule

```
---
```

---

## Images

```
![Alt text](https://example.com/image.png)
```

---

## Tags (NoteVault special)

```
#tag-name   #another-tag   #category-subcategory
```

Tags are clickable and filter the note list.

---

*Back to [[Getting Started]]*
