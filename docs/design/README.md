# 設計規範（daily）

這個資料夾是本產品 UI 的設計規範。做設計或改畫面之前先讀這裡。

| 檔案 | 內容 |
| --- | --- |
| `UI_design_system.md` | **共用主檔**：Introvista 各產品共用的規範（顏色、字級、按鈕、表單、版面、元件）。六個產品 repo 放的是同一份。 |
| `product.md` | **本產品的差異**：這個產品跟共用主檔不一樣的地方，以及本產品自己的程式路徑對照。 |

## 怎麼用

1. 先讀 `UI_design_system.md`，再讀 `product.md`。
2. 兩份寫的不一樣時，**以 `product.md` 為準**（各產品可以有自己的 UI）。
3. 共用主檔是以 NameGain 為範本寫的，裡面的程式路徑（例如 `src/components/app-shell.tsx`）是 NameGain 的；其他產品套用的是視覺規則，本產品對應的路徑寫在 `product.md`。
4. 兩份都沒寫到的，沿用本產品現有畫面的做法，不要自己發明新的顏色或元件；需要新元件時在 SYNTRA 任務裡提出。

## 誰可以改

- **只有 Penny 可以修改這個資料夾**（GitHub 規則集 `syntra-design-docs` 會擋下其他人的推送）。
- Lili、Coder 只能照著用。覺得規範要調整，在 SYNTRA 任務留言說明要改什麼、為什麼，由 Penny 核准後修改。
- 共用主檔出新版時，由 Penny 一次更新到各產品 repo；各產品的差異留在 `product.md`，不會被覆蓋。

## 這個 repo 原有的設計文件

`docs/UI_design_system.md`、`docs/UI_design_system2.md`、`docs/UI_design_system3.md`

這些是先前的版本或本產品專屬的補充，仍然保留。跟本資料夾衝突時以本資料夾為準；確定要沿用的內容請搬進 `product.md`。
