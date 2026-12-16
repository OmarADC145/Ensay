# Review a local HTML correction

A page without a declared language can make a screen reader choose the wrong pronunciation. A public inspection may flag `html-has-lang`. A separate source check in ENSAY Connect can propose one precise edit to an HTML file you control.

## Try the workflow

1. Create a local UTF-8 file named `example.html` with the example below, or choose a static file you are authorized to change.
2. In Connect, open **Review a fix** and choose the file. ENSAY must first reproduce the missing or blank attribute in that file.
3. Enter the page language, such as `es` for this example, and select **Preview change**. Review the exact opening tag. Changing the language invalidates the pending edit.
4. Select **Approve and verify copy** to create an isolated copy in memory. ENSAY repeats `source.v1.html-has-lang` on both versions. A passing copy must contain the selected language and match the approved edit exactly, preserving everything outside the opening tag.
5. Select **Download reviewed copy** to save a plain-text file named `ensay-reviewed.html.txt`. The original site and file remain unchanged. **Discard** clears the review and revokes the temporary download link. Remove any downloaded files separately.

```html
<!doctype html>
<html>
<head><title>Bienvenida</title></head>
<body><h1>Hola</h1></body>
</html>
```

Expected diff

```diff
-<html>
+<html lang="es">
```

## What verification covers

The local assertion measures a literal language declaration in a single explicit opening tag. The operator determines the appropriate language. Short language tags use the runtime's locale canonicalization. An existing nonempty value is left alone. A live page inspection, the source file and its reviewed copy are independent. Reinspect a separately deployed test revision to check the served page. No deployment, theme update or Git push is performed.

The file stays in the browser tab. ENSAY reads the source as text and never renders the supplied page, loads its assets or sends the file to a model or server. The downloaded copy retains any original scripts and sensitive information. Treat it as untrusted source. Review it in a text editor.

Supported input is UTF-8 HTML up to 512 KiB including the proposed change, an optional byte-order mark and HTML5 doctype, and a short root tag in the first 4,096 characters. Only simple quoted `class`, `id`, `dir` and `lang` values are accepted. Duplicate roots, unrecognized markup in the prologue, ambiguous attributes and templated roots receive no automatic edit. The check cannot validate a dynamic language choice in a Shopify theme or JavaScript application.

After an independently approved change to the served test page, return to the existing inspection and press **Recheck** without changing the address or mode. This reruns the original public checks. See [comparison limits](CONNECT.md).

Run `node --test tests/direct-fix.test.ts` to verify byte preservation, rejection of unrelated edits and input limits.
