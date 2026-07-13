import 'reflect-metadata';
import { MODULE_METADATA } from '@nestjs/common/constants';
import { describe, expect, it } from 'vitest';
import { AppModule } from '../../src/app.module';
import { ListenerModule } from '../../src/listener/listener.module';

describe('ListenerModule wiring', () => {
  it('is imported by AppModule', () => {
    const imports = Reflect.getMetadata(MODULE_METADATA.IMPORTS, AppModule);

    expect(imports).toContain(ListenerModule);
  });
});
