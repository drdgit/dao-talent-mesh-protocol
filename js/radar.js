class RadarChart {
    constructor(canvasId, options = {}) {
        this.canvas = document.getElementById(canvasId);
        if (!this.canvas) return;
        this.ctx = this.canvas.getContext('2d');
        this.dpr = window.devicePixelRatio || 1;
        this.width = this.canvas.width;
        this.height = this.canvas.height;
        this.canvas.style.width = this.width + 'px';
        this.canvas.style.height = this.height + 'px';
        this.canvas.width = this.width * this.dpr;
        this.canvas.height = this.height * this.dpr;
        this.ctx.scale(this.dpr, this.dpr);

        this.centerX = this.width / 2;
        this.centerY = this.height / 2 + 10;
        this.radius = Math.min(this.width, this.height) / 2 - 60;
        this.dimensions = options.dimensions || AppData.dimensions;
        this.animationProgress = 0;
        this.targetProgress = 1;
    }

    draw(dataSets = [], compareSet = null) {
        this.ctx.clearRect(0, 0, this.width, this.height);
        this.drawGrid();
        this.drawAxes();
        this.drawLabels();

        dataSets.forEach((ds, idx) => {
            const color = idx === 0 ? '#00d4aa' : '#3b82f6';
            const fillColor = idx === 0 ? 'rgba(0, 212, 170, 0.15)' : 'rgba(59, 130, 246, 0.15)';
            this.drawDataPolygon(ds, color, fillColor);
        });

        if (compareSet) {
            this.drawDataPolygon(compareSet, '#ff6b6b', 'rgba(255, 107, 107, 0.08)', true);
        }
    }

    drawGrid() {
        const levels = 5;
        this.ctx.strokeStyle = 'rgba(148, 163, 184, 0.15)';
        this.ctx.lineWidth = 1;

        for (let i = 1; i <= levels; i++) {
            const r = (this.radius / levels) * i;
            this.ctx.beginPath();
            for (let j = 0; j < this.dimensions.length; j++) {
                const angle = (Math.PI * 2 / this.dimensions.length) * j - Math.PI / 2;
                const x = this.centerX + Math.cos(angle) * r;
                const y = this.centerY + Math.sin(angle) * r;
                if (j === 0) this.ctx.moveTo(x, y);
                else this.ctx.lineTo(x, y);
            }
            this.ctx.closePath();
            this.ctx.stroke();
        }
    }

    drawAxes() {
        this.ctx.strokeStyle = 'rgba(148, 163, 184, 0.2)';
        this.ctx.lineWidth = 1;
        for (let i = 0; i < this.dimensions.length; i++) {
            const angle = (Math.PI * 2 / this.dimensions.length) * i - Math.PI / 2;
            const x = this.centerX + Math.cos(angle) * this.radius;
            const y = this.centerY + Math.sin(angle) * this.radius;
            this.ctx.beginPath();
            this.ctx.moveTo(this.centerX, this.centerY);
            this.ctx.lineTo(x, y);
            this.ctx.stroke();
        }
    }

    drawLabels() {
        this.ctx.fillStyle = '#94a3b8';
        this.ctx.font = '12px -apple-system, BlinkMacSystemFont, sans-serif';
        this.ctx.textAlign = 'center';
        this.ctx.textBaseline = 'middle';

        for (let i = 0; i < this.dimensions.length; i++) {
            const angle = (Math.PI * 2 / this.dimensions.length) * i - Math.PI / 2;
            const labelRadius = this.radius + 28;
            const x = this.centerX + Math.cos(angle) * labelRadius;
            const y = this.centerY + Math.sin(angle) * labelRadius;
            this.ctx.fillText(this.dimensions[i].label, x, y);
        }
    }

    drawDataPolygon(data, strokeColor, fillColor, isDashed = false) {
        const values = this.dimensions.map(d => data[d.key] || 0);
        const progress = this.animationProgress;

        this.ctx.beginPath();
        for (let i = 0; i < values.length; i++) {
            const angle = (Math.PI * 2 / values.length) * i - Math.PI / 2;
            const val = values[i] * progress;
            const r = (val / 100) * this.radius;
            const x = this.centerX + Math.cos(angle) * r;
            const y = this.centerY + Math.sin(angle) * r;
            if (i === 0) this.ctx.moveTo(x, y);
            else this.ctx.lineTo(x, y);
        }
        this.ctx.closePath();

        this.ctx.fillStyle = fillColor;
        this.ctx.fill();

        this.ctx.strokeStyle = strokeColor;
        this.ctx.lineWidth = 2.5;
        if (isDashed) {
            this.ctx.setLineDash([6, 4]);
        } else {
            this.ctx.setLineDash([]);
        }
        this.ctx.stroke();
        this.ctx.setLineDash([]);

        // Draw points
        for (let i = 0; i < values.length; i++) {
            const angle = (Math.PI * 2 / values.length) * i - Math.PI / 2;
            const val = values[i] * progress;
            const r = (val / 100) * this.radius;
            const x = this.centerX + Math.cos(angle) * r;
            const y = this.centerY + Math.sin(angle) * r;

            this.ctx.beginPath();
            this.ctx.arc(x, y, 4, 0, Math.PI * 2);
            this.ctx.fillStyle = strokeColor;
            this.ctx.fill();
            this.ctx.strokeStyle = '#0a0e17';
            this.ctx.lineWidth = 2;
            this.ctx.stroke();
        }
    }

    animate(dataSets, compareSet) {
        this.animationProgress = 0;
        const animateFrame = () => {
            this.animationProgress += 0.04;
            if (this.animationProgress >= 1) this.animationProgress = 1;
            this.draw(dataSets, compareSet);
            if (this.animationProgress < 1) {
                requestAnimationFrame(animateFrame);
            }
        };
        animateFrame();
    }
}
