import { useRef, useState } from 'react';
import { errorText } from '../utils/apiError';
import { checkForm } from '../utils/formRules';

/**
 * Checks a form, sends it once at a time and keeps the errors.
 * `serverFields` says which field a refusal belongs to: [[/roll number/i, 'roll_number']].
 * Anything else goes to `errors.form`.
 */
export default function useFormSave(rules, serverFields = []) {
    const [errors, setErrors] = useState({});
    const [saving, setSaving] = useState(false);
    const savingRef = useRef(false); // a second click comes before React shows the button as disabled

    const save = async (values, send, fallback = 'This could not be saved. Please try again.') => {
        if (savingRef.current) return;
        const found = checkForm(values, rules);
        setErrors(found);
        if (Object.keys(found).length > 0) return;

        savingRef.current = true;
        setSaving(true);
        try {
            await send();
        } catch (error) {
            const message = errorText(error, fallback);
            const field = serverFields.find(([pattern]) => pattern.test(message))?.[1] || 'form';
            setErrors(message ? { [field]: message } : {});
        } finally {
            savingRef.current = false;
            setSaving(false);
        }
    };

    /** The error props of a TextField. `hint` is the text below it while there is no error. */
    const fieldProps = (field, hint) => ({
        error: Boolean(errors[field]),
        helperText: errors[field] || hint,
    });
    const clearError = (...fields) =>
        setErrors((prev) => Object.fromEntries(Object.entries(prev).filter(([field]) => !fields.includes(field))));
    const resetErrors = () => setErrors({});

    return { errors, saving, save, fieldProps, clearError, resetErrors };
}
