/** Lower case without accents, so "Nguyen Van Dung" finds "Nguyễn Văn Dũng". */
export const searchKey = (text: string) =>
  text
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    // "đ" is a letter of its own, not "d" plus a mark.
    .replace(/đ/g, "d");

const words = (text: string) => searchKey(text).match(/[\p{L}\p{N}]+/gu) ?? [];

/** True if every typed word starts a word of the label, so "an" does not find "Văn". */
export function matchesSearch(label: string, search: string): boolean {
  const labelWords = words(label);
  return words(search).every((typed) => labelWords.some((word) => word.startsWith(typed)));
}
