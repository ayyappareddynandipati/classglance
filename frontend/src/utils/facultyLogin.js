const TITLES = new Set(['dr', 'prof', 'professor', 'mr', 'mrs', 'ms', 'miss', 'sri', 'shri', 'smt', 'er']);

// "Dr. Rajesh Kumar" -> ['rajesh', 'kumar']
const nameWords = (fullName) => {
    const words = fullName
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .replace(/['’]/g, '')
        .split(/[^a-z0-9]+/)
        .filter(Boolean);
    while (words.length > 0 && TITLES.has(words[0])) words.shift();
    return words;
};

// "Dr. Rajesh Sharma" -> "R", for the profile circle.
export const nameInitial = (name) => (nameWords(name)[0] || name.trim()).charAt(0).toUpperCase();

// First and last word of the name. A number is added only when that login already exists.
export const suggestUsername = (fullName, takenUsernames = []) => {
    const words = nameWords(fullName);
    if (words.length === 0) return '';
    const base = words.length === 1 ? words[0] : `${words[0]}.${words[words.length - 1]}`;
    const taken = new Set(takenUsernames.map((name) => name.trim().toLowerCase()));
    let username = base;
    for (let n = 2; taken.has(username); n += 1) username = `${base}${n}`;
    return username;
};

// The same first password for every teacher. They must change it at the first login.
export const DEFAULT_FACULTY_PASSWORD = 'Faculty@123';
