/** Download data that is already in the browser (text, or a file the API sent) as a file. */
export const saveFile = (filename, data, type) => {
    const link = document.createElement('a');
    link.href = window.URL.createObjectURL(new Blob([data], type ? { type } : undefined));
    link.setAttribute('download', filename);
    document.body.appendChild(link);
    link.click();
    link.remove();
};

export const saveCsv = (filename, text) => saveFile(filename, text, 'text/csv;charset=utf-8;');
