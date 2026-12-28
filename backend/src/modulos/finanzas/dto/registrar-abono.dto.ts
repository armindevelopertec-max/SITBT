import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsDateString, IsEnum, IsNumber, IsOptional, IsString, MaxLength, Min } from 'class-validator';
import { EstadoAbonoCargo, MetodoPagoAbono } from '../../../entidades/abono-cargo.entidad';

export class RegistrarAbonoCargoDto {
  @ApiProperty({ example: 150.0 })
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0.01)
  monto: number;

  @ApiProperty({ enum: MetodoPagoAbono })
  @IsEnum(MetodoPagoAbono)
  metodoPago: MetodoPagoAbono;

  @ApiPropertyOptional({ description: 'Referencia bancaria/QR/transacción' })
  @IsOptional()
  @IsString()
  @MaxLength(80)
  referenciaPago?: string;

  @ApiPropertyOptional({ description: 'URL/clave del comprobante (MinIO/S3)' })
  @IsOptional()
  @IsString()
  comprobanteUrl?: string;

  @ApiPropertyOptional({ description: 'Fecha/hora ISO del pago; por defecto ahora' })
  @IsOptional()
  @IsDateString()
  fechaPago?: string;

  @ApiPropertyOptional({ description: 'Recibo interno (NO fiscal)' })
  @IsOptional()
  @IsString()
  @MaxLength(60)
  reciboInterno?: string;

  @ApiPropertyOptional({ description: 'Nro. factura externa (cruce manual)' })
  @IsOptional()
  @IsString()
  @MaxLength(80)
  nroFacturaExterna?: string;

  @ApiPropertyOptional({ description: 'Fecha emisión factura externa' })
  @IsOptional()
  @IsDateString()
  fechaEmisionFactura?: string;

  @ApiPropertyOptional({ enum: [EstadoAbonoCargo.PENDIENTE, EstadoAbonoCargo.REGISTRADO, EstadoAbonoCargo.CONFIRMADO] })
  @IsOptional()
  @IsEnum(EstadoAbonoCargo)
  estado?: EstadoAbonoCargo;

  @ApiPropertyOptional({ description: 'Clave de idempotencia para evitar duplicados por reintento' })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  claveIdempotencia?: string;
}

export class AnularAbonoDto {
  @ApiProperty({ description: 'Motivo de anulación (obligatorio para auditoría)' })
  @IsString()
  @MaxLength(500)
  motivo: string;
}

export class ConciliarAbonoDto {
  @ApiPropertyOptional({ description: 'Referencia/nota de conciliación' })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  referencia?: string;
}
