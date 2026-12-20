import React from 'react';
import { Alert, Box, Button, Dialog, DialogActions, DialogContent, DialogTitle, Typography } from '@mui/material';
import { downloadCsvText } from '../../utils/csvDownload';

/** Reusable bulk CSV/Excel upload dialog for Students, Sections, Faculty, and Timetable. */
const BulkImportDialog = ({
    open,
    onClose,
    title,
    description,
    sampleCsvFilename,
    sampleCsvContent,
    onDownloadExcel = null,
    file,
    onFileChange,
    extraFields = null,
    result,
    extraResultAction = null,
    isImporting,
    onSubmit,
}) => (
    <Dialog open={open} onClose={() => !isImporting && onClose()} maxWidth="sm" fullWidth>
        <DialogTitle sx={{ fontWeight: 500 }}>{title}</DialogTitle>
        <DialogContent>
            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2, pt: 1 }}>
                <Alert severity="info">{description}</Alert>
                <Box
                    sx={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        flexWrap: 'wrap',
                        gap: 1,
                    }}
                >
                    <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
                        {sampleCsvContent && (
                            <Button
                                size="small"
                                variant="outlined"
                                onClick={() => downloadCsvText(sampleCsvFilename, sampleCsvContent)}
                            >
                                Download Sample CSV
                            </Button>
                        )}
                        {onDownloadExcel && (
                            <Button size="small" variant="outlined" onClick={onDownloadExcel}>
                                Download Sample Excel (.xlsx)
                            </Button>
                        )}
                    </Box>
                    <Button size="small" component="label" variant="outlined">
                        Choose Spreadsheet
                        <input
                            type="file"
                            hidden
                            accept=".csv,.xlsx,.xls"
                            onChange={(e) => onFileChange(e.target.files?.[0] || null)}
                        />
                    </Button>
                </Box>
                {file && (
                    <Typography variant="caption" color="text.secondary">
                        Selected: {file.name}
                    </Typography>
                )}
                {extraFields}
                {result && (
                    <Alert severity={result.created_count > 0 ? 'success' : 'warning'}>
                        <Box>{result.message}</Box>
                        {result.errors?.length > 0 && (
                            <Box sx={{ mt: 1, fontSize: '0.75rem' }}>
                                {result.errors.slice(0, 5).map((err, i) => (
                                    <div key={i}>{err}</div>
                                ))}
                            </Box>
                        )}
                        {extraResultAction && <Box sx={{ mt: 1.25 }}>{extraResultAction}</Box>}
                    </Alert>
                )}
            </Box>
        </DialogContent>
        <DialogActions sx={{ p: 2 }}>
            <Button onClick={onClose} disabled={isImporting}>
                Close
            </Button>
            <Button variant="contained" onClick={onSubmit} disabled={isImporting || !file}>
                {isImporting ? 'Importing...' : 'Import'}
            </Button>
        </DialogActions>
    </Dialog>
);

export default BulkImportDialog;
