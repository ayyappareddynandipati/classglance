import React, { useState } from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { expect, it } from 'vitest';
import SectionPicker from '../features/admin/SectionPicker';

const SECTIONS = [
    { id: 1, name: '3rd Year - CSE - A', academic_year: '2026-2027' },
    { id: 2, name: '3rd Year - ECE - A', academic_year: '2026-2027' },
    { id: 3, name: '2nd Year - CSE - A', academic_year: '2026-2027' },
];

const Harness = ({ initial = [] }) => {
    const [ids, setIds] = useState(initial);
    return (
        <>
            <SectionPicker sections={SECTIONS} value={ids} onChange={setIds} />
            <output data-testid="ids">{ids.join(',')}</output>
        </>
    );
};
const ids = () => screen.getByTestId('ids').textContent;

it('finds a section by words and keeps the list open to choose more', () => {
    render(<Harness />);
    expect(screen.getByText(/cannot take attendance until you assign one/)).toBeInTheDocument();
    const input = screen.getByLabelText('Assigned Sections');
    act(() => input.focus());
    fireEvent.change(input, { target: { value: '3rd cse' } });
    expect(screen.getAllByRole('option')).toHaveLength(1);
    fireEvent.click(screen.getByRole('option'));
    expect(ids()).toBe('1');
    expect(screen.getByRole('listbox')).toBeInTheDocument();
    expect(screen.getByText('1 of 3 chosen')).toBeInTheDocument();
});

it('selects every section and removes one with its x', () => {
    render(<Harness />);
    fireEvent.click(screen.getByRole('button', { name: 'Select all' }));
    expect(ids()).toBe('1,2,3');
    expect(screen.queryByRole('button', { name: 'Select all' })).not.toBeInTheDocument();
    fireEvent.click(screen.getAllByTestId('CancelIcon')[1]);
    expect(ids()).toBe('1,3');
});
