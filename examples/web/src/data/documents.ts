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

// Демонстрационные документы для примеров встраивания.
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
