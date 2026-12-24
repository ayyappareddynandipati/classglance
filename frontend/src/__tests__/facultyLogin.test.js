import { describe, expect, it } from 'vitest';
import { nameInitial, suggestUsername } from '../utils/facultyLogin';

describe('faculty username from the name', () => {
    it.each([
        ['Rajesh Kumar', 'rajesh.kumar'],
        ['Rajesh Reddy', 'rajesh.reddy'],
        ['Dr. Rajesh Kumar', 'rajesh.kumar'],
        ['Prof. Dr. Priya  Mehta ', 'priya.mehta'],
        ['K. Ravi', 'k.ravi'],
        ['Rajesh Mohan Kumar', 'rajesh.kumar'],
        ["José D'Souza", 'jose.dsouza'],
        ['Lakshmi', 'lakshmi'],
        ['', ''],
        ['Dr.', ''],
    ])('%s -> %s', (name, username) => expect(suggestUsername(name)).toBe(username));

    it('adds a number only for the same name, whatever the letter case', () => {
        expect(suggestUsername('Rajesh Reddy', ['rajesh.kumar'])).toBe('rajesh.reddy');
        expect(suggestUsername('Rajesh Kumar', ['Rajesh.Kumar'])).toBe('rajesh.kumar2');
        expect(suggestUsername('Rajesh Kumar', ['rajesh.kumar', 'rajesh.kumar2'])).toBe('rajesh.kumar3');
    });
});

it.each([
    ['Dr. Rajesh Sharma', 'R'],
    ['prof_rao', 'R'],
    ['admin', 'A'],
    ['Dr.', 'D'],
    ['', ''],
])('profile letter of "%s" is "%s"', (name, letter) => expect(nameInitial(name)).toBe(letter));
