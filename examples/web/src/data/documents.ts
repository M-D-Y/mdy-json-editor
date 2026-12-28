// Copyright 2026 Muratov Dmitry
// SPDX-License-Identifier: Apache-2.0
// Licensed under the Apache License, Version 2.0 (the "License");
// see the LICENSE file for the full text.


// Демонстрационные документы для примеров встраивания.

// Эталонные документы из test-data: те же файлы, на которых идут тесты.
import referenceJson from '../../../../test-data/test-JSON.json?raw';
import referenceSchema from '../../../../test-data/test-SCHEMA.json?raw';

export const testJson = referenceJson;
export const testSchema = referenceSchema;

export const petstoreYaml = `openapi: 3.0.0
info:
  title: Petstore
  version: 1.0.0
paths: {}
components:
  schemas:
    Pet:
      type: object
      required: [id, name]
      properties:
        id:
          type: integer
          format: int64
          default: 0
        name:
          type: string
        status:
          type: string
          enum: [available, pending, sold]
        tags:
          type: array
          items:
            type: string
`;

export const petstoreJson = `{
  "openapi": "3.0.0",
  "info": { "title": "Petstore", "version": "1.0.0" },
  "paths": {},
  "components": {
    "schemas": {
      "Pet": {
        "type": "object",
        "required": ["id", "name"],
        "properties": {
          "id": { "type": "integer", "format": "int64", "default": 0 },
          "name": { "type": "string" },
          "status": { "type": "string", "enum": ["available", "pending", "sold"] }
        }
      }
    }
  }
}`;

export const usersJson = `{
  "users": [
    { "name": "Ann", "age": 30, "address": { "city": "Berlin", "zip": "10115" } },
    { "name": "Bob", "age": 41, "address": { "city": "Hamburg", "zip": "20095" } },
    { "name": "Cid", "age": 25 }
  ]
}`;

export const configYaml = `# Application settings
server:
  host: 127.0.0.1
  port: 8080
  features:
    - logging
    - metrics
database:
  url: postgres://localhost/app
  pool: 10
`;
