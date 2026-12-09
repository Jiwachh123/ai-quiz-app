"use strict";
/*
 * ATTENTION: An "eval-source-map" devtool has been used.
 * This devtool is neither made for production nor for readable output files.
 * It uses "eval()" calls to create a separate source file with attached SourceMaps in the browser devtools.
 * If you are trying to read the output file, select a different devtool (https://webpack.js.org/configuration/devtool/)
 * or disable the default devtool with "devtool: false".
 * If you are looking for production-ready output files, see mode: "production" (https://webpack.js.org/configuration/mode/).
 */
exports.id = "_rsc_backend_lib_email-key_ts";
exports.ids = ["_rsc_backend_lib_email-key_ts"];
exports.modules = {

/***/ "(rsc)/./backend/lib/email-key.ts":
/*!**********************************!*\
  !*** ./backend/lib/email-key.ts ***!
  \**********************************/
/***/ ((__unused_webpack_module, __webpack_exports__, __webpack_require__) => {

eval("__webpack_require__.r(__webpack_exports__);\n/* harmony export */ __webpack_require__.d(__webpack_exports__, {\n/* harmony export */   emailKey: () => (/* binding */ emailKey)\n/* harmony export */ });\n// Same helper exists in frontend/lib/email-key.ts - keep both copies identical.\n// One canonical form of an email, so \"a.b@gmail.com\", \"ab@gmail.com\" and \"ab+x@gmail.com\"\n// are the SAME account (fixes duplicate accounts from Google vs OTP sign-up).\nfunction emailKey(email) {\n    const e = String(email || \"\").trim().toLowerCase();\n    const at = e.lastIndexOf(\"@\");\n    if (at < 1) return e;\n    const local = e.slice(0, at);\n    const domain = e.slice(at + 1);\n    if (domain === \"gmail.com\" || domain === \"googlemail.com\") {\n        return `${local.split(\"+\")[0].replace(/\\./g, \"\")}@gmail.com`;\n    }\n    return e;\n}\n//# sourceURL=[module]\n//# sourceMappingURL=data:application/json;charset=utf-8;base64,eyJ2ZXJzaW9uIjozLCJmaWxlIjoiKHJzYykvLi9iYWNrZW5kL2xpYi9lbWFpbC1rZXkudHMiLCJtYXBwaW5ncyI6Ijs7OztBQUFBLGdGQUFnRjtBQUNoRiwwRkFBMEY7QUFDMUYsOEVBQThFO0FBQ3ZFLFNBQVNBLFNBQVNDLEtBQWE7SUFDcEMsTUFBTUMsSUFBSUMsT0FBT0YsU0FBUyxJQUFJRyxJQUFJLEdBQUdDLFdBQVc7SUFDaEQsTUFBTUMsS0FBS0osRUFBRUssV0FBVyxDQUFDO0lBQ3pCLElBQUlELEtBQUssR0FBRyxPQUFPSjtJQUNuQixNQUFNTSxRQUFRTixFQUFFTyxLQUFLLENBQUMsR0FBR0g7SUFDekIsTUFBTUksU0FBU1IsRUFBRU8sS0FBSyxDQUFDSCxLQUFLO0lBQzVCLElBQUlJLFdBQVcsZUFBZUEsV0FBVyxrQkFBa0I7UUFDekQsT0FBTyxHQUFHRixNQUFNRyxLQUFLLENBQUMsSUFBSSxDQUFDLEVBQUUsQ0FBQ0MsT0FBTyxDQUFDLE9BQU8sSUFBSSxVQUFVLENBQUM7SUFDOUQ7SUFDQSxPQUFPVjtBQUNUIiwic291cmNlcyI6WyJEOlxcYWktcXVpei1hcHBcXGJhY2tlbmRcXGxpYlxcZW1haWwta2V5LnRzIl0sInNvdXJjZXNDb250ZW50IjpbIi8vIFNhbWUgaGVscGVyIGV4aXN0cyBpbiBmcm9udGVuZC9saWIvZW1haWwta2V5LnRzIC0ga2VlcCBib3RoIGNvcGllcyBpZGVudGljYWwuXHJcbi8vIE9uZSBjYW5vbmljYWwgZm9ybSBvZiBhbiBlbWFpbCwgc28gXCJhLmJAZ21haWwuY29tXCIsIFwiYWJAZ21haWwuY29tXCIgYW5kIFwiYWIreEBnbWFpbC5jb21cIlxyXG4vLyBhcmUgdGhlIFNBTUUgYWNjb3VudCAoZml4ZXMgZHVwbGljYXRlIGFjY291bnRzIGZyb20gR29vZ2xlIHZzIE9UUCBzaWduLXVwKS5cclxuZXhwb3J0IGZ1bmN0aW9uIGVtYWlsS2V5KGVtYWlsOiBzdHJpbmcpOiBzdHJpbmcge1xyXG4gIGNvbnN0IGUgPSBTdHJpbmcoZW1haWwgfHwgXCJcIikudHJpbSgpLnRvTG93ZXJDYXNlKCk7XHJcbiAgY29uc3QgYXQgPSBlLmxhc3RJbmRleE9mKFwiQFwiKTtcclxuICBpZiAoYXQgPCAxKSByZXR1cm4gZTtcclxuICBjb25zdCBsb2NhbCA9IGUuc2xpY2UoMCwgYXQpO1xyXG4gIGNvbnN0IGRvbWFpbiA9IGUuc2xpY2UoYXQgKyAxKTtcclxuICBpZiAoZG9tYWluID09PSBcImdtYWlsLmNvbVwiIHx8IGRvbWFpbiA9PT0gXCJnb29nbGVtYWlsLmNvbVwiKSB7XHJcbiAgICByZXR1cm4gYCR7bG9jYWwuc3BsaXQoXCIrXCIpWzBdLnJlcGxhY2UoL1xcLi9nLCBcIlwiKX1AZ21haWwuY29tYDtcclxuICB9XHJcbiAgcmV0dXJuIGU7XHJcbn1cclxuIl0sIm5hbWVzIjpbImVtYWlsS2V5IiwiZW1haWwiLCJlIiwiU3RyaW5nIiwidHJpbSIsInRvTG93ZXJDYXNlIiwiYXQiLCJsYXN0SW5kZXhPZiIsImxvY2FsIiwic2xpY2UiLCJkb21haW4iLCJzcGxpdCIsInJlcGxhY2UiXSwiaWdub3JlTGlzdCI6W10sInNvdXJjZVJvb3QiOiIifQ==\n//# sourceURL=webpack-internal:///(rsc)/./backend/lib/email-key.ts\n");

/***/ })

};
;