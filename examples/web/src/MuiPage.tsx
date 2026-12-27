// Copyright 2026 Muratov Dmitry
// SPDX-License-Identifier: Apache-2.0
//
// Licensed under the Apache License, Version 2.0 (the "License");
// you may not use this file except in compliance with the License.
// You may obtain a copy of the License at
//
//     http://www.apache.org/licenses/LICENSE-2.0
//
// Unless required by applicable law or agreed to in writing, software
// distributed under the License is distributed on an "AS IS" BASIS,
// WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
// See the License for the specific language governing permissions and
// limitations under the License.

import { useState } from 'react';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Drawer from '@mui/material/Drawer';
import FormControlLabel from '@mui/material/FormControlLabel';
import Stack from '@mui/material/Stack';
import Switch from '@mui/material/Switch';
import Typography from '@mui/material/Typography';
import { JsonInputDialog, JsonTextField } from '@mdy-json-editor/mui';
import { configYaml, petstoreYaml } from './data/documents';

interface MuiPageProps {
  mode: 'light' | 'dark';
  onToggleMode: () => void;
}

/** Пример в MUI-приложении: поле как TextField, диалог в теме приложения, поле в Drawer. */
export default function MuiPage({ mode, onToggleMode }: MuiPageProps) {
  const [config, setConfig] = useState(configYaml);
  const [schema, setSchema] = useState(petstoreYaml);
  const [readOnly, setReadOnly] = useState(false);
  const [error, setError] = useState<string | undefined>(undefined);
  const [drawerOpen, setDrawerOpen] = useState(false);

  return (
    <Box sx={{ p: 3, maxWidth: 900 }}>
      <Typography variant="h5" gutterBottom>
        JSON Table Editor — MUI adapter
      </Typography>
      <Typography variant="body2" color="text.secondary" gutterBottom>
        <code>JsonTextField</code> from <code>@mdy-json-editor/mui</code>: looks like a theme TextField and opens the
        table editor in a dialog. The field follows the application theme.
      </Typography>

      <Stack direction="row" spacing={2} sx={{ my: 2, alignItems: 'center' }}>
        <Button variant="outlined" onClick={onToggleMode}>
          Theme: {mode}
        </Button>
        <FormControlLabel
          control={<Switch checked={readOnly} onChange={event => setReadOnly(event.target.checked)} />}
          label="Read only"
        />
        <Button variant="outlined" onClick={() => setDrawerOpen(true)}>
          Edit in drawer
        </Button>
      </Stack>

      <Stack spacing={3}>
        <JsonTextField
          label="Config"
          value={config}
          onChange={setConfig}
          onBlur={() => setError(config.trim() === '' ? 'The document is empty' : undefined)}
          error={error}
          helperText="YAML or JSON; the summary is read-only, Edit opens the table."
          readOnly={readOnly}
          size="small"
        />
        <JsonTextField label="OpenAPI schema" value={schema} onChange={setSchema} readOnly={readOnly} dialogTitle="Edit schema" />
        <JsonInputDialog
          value={config}
          onChange={setConfig}
          title="Edit config"
          buttonLabel="Open config dialog"
          readOnly={readOnly}
        />
      </Stack>

      <Drawer anchor="right" open={drawerOpen} onClose={() => setDrawerOpen(false)}>
        <Box sx={{ width: 'min(720px, 96vw)', p: 2 }}>
          <Typography variant="h6" gutterBottom>
            Config
          </Typography>
          <JsonTextField label="Config" value={config} onChange={setConfig} readOnly={readOnly} />
          <Box sx={{ mt: 2 }}>
            <Button onClick={() => setDrawerOpen(false)}>Close</Button>
          </Box>
        </Box>
      </Drawer>
    </Box>
  );
}
